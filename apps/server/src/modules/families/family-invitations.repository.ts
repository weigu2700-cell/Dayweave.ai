import type { FamilyInvitationSummary } from '@dayweave/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '../../database/database.provider.js';
import { familyInvitations as invites } from '../../database/schema/families.js';

const fields = {
  invitationId: invites.id,
  // PostgreSQL 将带时区时间序列化为 ISO 8601 字符串，保留微秒精度。
  createdAt: sql<string>`to_json(${invites.createdAt})`,
  expiresAt: sql<string>`to_json(${invites.expiresAt})`,
};

const active = (familyId: string) =>
  and(
    eq(invites.familyId, familyId),
    isNull(invites.revokedAt),
    isNull(invites.acceptedAt),
    gt(invites.expiresAt, sql`statement_timestamp()`),
  );

@Injectable()
export class FamilyInvitationsRepository {
  async create(
    tx: DatabaseTransaction,
    values: { familyId: string; createdByMemberId: string; tokenHash: string },
  ): Promise<FamilyInvitationSummary> {
    const [row] = await tx.insert(invites).values(values).returning(fields);
    return row;
  }

  listActive(
    tx: DatabaseTransaction,
    familyId: string,
  ): Promise<FamilyInvitationSummary[]> {
    return tx
      .select(fields)
      .from(invites)
      .where(active(familyId))
      .orderBy(desc(invites.createdAt), invites.id);
  }

  async revoke(
    tx: DatabaseTransaction,
    familyId: string,
    invitationId: string,
  ): Promise<boolean> {
    const result = await tx
      .update(invites)
      .set({ revokedAt: sql`statement_timestamp()` })
      .where(and(active(familyId), eq(invites.id, invitationId)));
    return result.rowCount === 1;
  }
}
