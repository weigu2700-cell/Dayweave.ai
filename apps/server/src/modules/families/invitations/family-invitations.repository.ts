import assert from 'node:assert/strict';
import type {
  UserId,
  FamilyId,
  MemberId,
  InvitationId,
} from '@dayweave/contracts/identifiers';
import type { FamilyInvitationSummary } from '@dayweave/contracts';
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
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  familyInvitations as invites,
  familyMembers,
  users,
} from '../../../database/schema/families.js';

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

export class DrizzleInvitationsRepository {
  constructor(private readonly db: NodePgDatabase) {}

  async create(values: {
    familyId: FamilyId;
    createdByMemberId: MemberId;
    tokenHash: string;
  }): Promise<FamilyInvitationSummary> {
    const [row] = await this.db
      .insert(invites)
      .values(values)
      .returning(fields);
    assert(row, '数据库写入未返回记录');
    return row;
  }

  async lockActive(
    tokenHash: string,
  ): Promise<{ id: InvitationId; familyId: FamilyId } | undefined> {
    const owner = this.db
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
    const [invite] = await this.db
      .select({ id: invites.id, familyId: invites.familyId })
      .from(invites)
      .where(and(eq(invites.tokenHash, tokenHash), available, exists(owner)))
      .for('update');
    return invite;
  }

  async accept(
    invitationId: InvitationId,
    userId: UserId,
    memberId: MemberId,
  ): Promise<boolean> {
    // 等待成员唯一索引冲突期间可能发生移除，写入时再按数据库原始精度判断。
    const removedSince = this.db
      .select({ id: familyMembers.id })
      .from(familyMembers)
      .where(
        and(
          eq(familyMembers.familyId, invites.familyId),
          eq(familyMembers.userId, userId),
          gte(familyMembers.removedAt, invites.createdAt),
        ),
      );
    const result = await this.db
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

  listActive(familyId: FamilyId): Promise<FamilyInvitationSummary[]> {
    return this.db
      .select(fields)
      .from(invites)
      .where(active(familyId))
      .orderBy(desc(invites.createdAt), invites.id);
  }

  async revoke(
    familyId: FamilyId,
    invitationId: InvitationId,
  ): Promise<boolean> {
    const target = and(active(familyId), eq(invites.id, invitationId));
    // 撤销可能在等锁时跨过到期时间。拿到锁后，更新语句会以新的时间复查。
    const [locked] = await this.db
      .select({ id: invites.id })
      .from(invites)
      .where(target)
      .for('update');

    if (!locked) {
      return false;
    }

    const result = await this.db
      .update(invites)
      .set({ revokedAt: sql`statement_timestamp()` })
      .where(target);
    return result.rowCount === 1;
  }
}
