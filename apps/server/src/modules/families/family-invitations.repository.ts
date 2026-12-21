import assert from 'node:assert/strict';
import type {
  UserId,
  FamilyId,
  MemberId,
  InvitationId,
} from '@dayweave/contracts/identifiers';
import type { FamilyInvitationSummary } from '@dayweave/contracts';
import { Injectable } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  exists,
  gt,
  gte,
  isNull,
  notExists,
  sql,
} from 'drizzle-orm';
import type { DatabaseTransaction } from '../../database/database.provider.js';
import {
  familyInvitations as invites,
  familyMembers,
  users,
} from '../../database/schema/families.js';

const fields = {
  invitationId: invites.id,
  // PostgreSQL 将带时区时间序列化为 ISO 8601 字符串，保留微秒精度。
  createdAt: sql<string>`to_json(${invites.createdAt})`,
  expiresAt: sql<string>`to_json(${invites.expiresAt})`,
};

const available = and(
  isNull(invites.revokedAt),
  isNull(invites.acceptedAt),
  gt(invites.expiresAt, sql`statement_timestamp()`),
);
const active = (familyId: FamilyId) =>
  and(eq(invites.familyId, familyId), available);

@Injectable()
export class FamilyInvitationsRepository {
  async create(
    tx: DatabaseTransaction,
    values: {
      familyId: FamilyId;
      createdByMemberId: MemberId;
      tokenHash: string;
    },
  ): Promise<FamilyInvitationSummary> {
    const [row] = await tx.insert(invites).values(values).returning(fields);
    assert(row, '数据库写入未返回记录');
    return row;
  }

  async lockActive(
    tx: DatabaseTransaction,
    tokenHash: string,
  ): Promise<{ id: InvitationId; familyId: FamilyId } | undefined> {
    const owner = tx
      .select({ id: familyMembers.id })
      .from(familyMembers)
      .innerJoin(users, eq(users.id, familyMembers.userId))
      .where(
        and(
          eq(familyMembers.id, invites.createdByMemberId),
          eq(familyMembers.familyId, invites.familyId),
          eq(familyMembers.role, 'owner'),
          eq(users.status, 'active'),
        ),
      )
      .for('share');
    const [invite] = await tx
      .select({ id: invites.id, familyId: invites.familyId })
      .from(invites)
      .where(and(eq(invites.tokenHash, tokenHash), available, exists(owner)))
      .for('update');
    return invite;
  }

  async accept(
    tx: DatabaseTransaction,
    invitationId: InvitationId,
    userId: UserId,
    memberId: MemberId,
  ): Promise<boolean> {
    // 等待成员唯一索引冲突期间可能发生移除，写入时再按数据库原始精度判断。
    const removedSince = tx
      .select({ id: familyMembers.id })
      .from(familyMembers)
      .where(
        and(
          eq(familyMembers.familyId, invites.familyId),
          eq(familyMembers.userId, userId),
          gte(familyMembers.removedAt, invites.createdAt),
        ),
      );
    const result = await tx
      .update(invites)
      .set({
        acceptedAt: sql`statement_timestamp()`,
        acceptedByMemberId: memberId,
      })
      .where(
        and(eq(invites.id, invitationId), available, notExists(removedSince)),
      );
    return result.rowCount === 1;
  }

  listActive(
    tx: DatabaseTransaction,
    familyId: FamilyId,
  ): Promise<FamilyInvitationSummary[]> {
    return tx
      .select(fields)
      .from(invites)
      .where(active(familyId))
      .orderBy(desc(invites.createdAt), invites.id);
  }

  async revoke(
    tx: DatabaseTransaction,
    familyId: FamilyId,
    invitationId: InvitationId,
  ): Promise<boolean> {
    const result = await tx
      .update(invites)
      .set({ revokedAt: sql`statement_timestamp()` })
      .where(and(active(familyId), eq(invites.id, invitationId)));
    return result.rowCount === 1;
  }
}
