import assert from 'node:assert/strict';
import type {
  UserId,
  FamilyId,
  MemberId,
} from '@dayweave/contracts/identifiers';
import type { FamilyMemberSummary, FamilyRole } from '@dayweave/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { alias } from 'drizzle-orm/pg-core';
import type { DatabaseTransaction } from '../../database/database.provider.js';
import { familyMembers, users } from '../../database/schema/families.js';
import { activeUser } from '../users/users.repository.js';

const viewer = alias(familyMembers, 'viewer');
const currentMember = (familyId: FamilyId, memberId: MemberId) =>
  and(
    eq(familyMembers.familyId, familyId),
    eq(familyMembers.id, memberId),
    isNull(familyMembers.removedAt),
  );

const memberSummary = {
  memberId: familyMembers.id,
  displayName: familyMembers.displayName,
  role: familyMembers.role,
  hasAccount: sql<boolean>`${familyMembers.userId} is not null`,
};

@Injectable()
export class FamilyMembersRepository {
  async findForShare(
    tx: DatabaseTransaction,
    userId: UserId,
    familyId: FamilyId,
  ): Promise<{ memberId: MemberId; role: FamilyRole } | undefined> {
    const rows = await tx
      .select({ memberId: familyMembers.id, role: familyMembers.role })
      .from(familyMembers)
      .where(
        and(
          eq(familyMembers.userId, userId),
          eq(familyMembers.familyId, familyId),
          isNull(familyMembers.removedAt),
        ),
      )
      .for('share');
    return rows.at(0);
  }

  async addUnlinkedMember(
    tx: DatabaseTransaction,
    familyId: FamilyId,
    displayName: string,
  ): Promise<FamilyMemberSummary> {
    const [member] = await tx
      .insert(familyMembers)
      .values({ familyId, displayName, userId: null, role: 'member' })
      .returning(memberSummary);
    assert(member, '数据库写入未返回记录');
    return member;
  }

  async join(
    tx: DatabaseTransaction,
    familyId: FamilyId,
    userId: UserId,
    displayName: string,
  ): Promise<MemberId | undefined> {
    const [member] = await tx
      .insert(familyMembers)
      .values({ familyId, userId, displayName, role: 'member' })
      .onConflictDoNothing({
        target: [familyMembers.familyId, familyMembers.userId],
        where: isNull(familyMembers.removedAt),
      })
      .returning({ id: familyMembers.id });
    return member?.id;
  }

  async lockForUpdate(
    tx: DatabaseTransaction,
    userId: UserId,
    familyId: FamilyId,
    memberId: MemberId,
  ): Promise<{
    actor: FamilyMemberSummary | undefined;
    target: FamilyMemberSummary | undefined;
  }> {
    // 改名和移除按相同顺序加锁，修改本人时仅锁一行。
    const rows = await tx
      .select({ member: memberSummary, userId: familyMembers.userId })
      .from(familyMembers)
      .where(
        and(
          eq(familyMembers.familyId, familyId),
          isNull(familyMembers.removedAt),
          or(eq(familyMembers.userId, userId), eq(familyMembers.id, memberId)),
        ),
      )
      .orderBy(familyMembers.id)
      .for('update');
    return {
      actor: rows.find((row) => row.userId === userId)?.member,
      target: rows.find((row) => row.member.memberId === memberId)?.member,
    };
  }

  async updateDisplayName(
    tx: DatabaseTransaction,
    familyId: FamilyId,
    memberId: MemberId,
    displayName: string,
  ): Promise<FamilyMemberSummary> {
    const [member] = await tx
      .update(familyMembers)
      .set({ displayName })
      .where(currentMember(familyId, memberId))
      .returning(memberSummary);
    assert(member, '数据库写入未返回记录');
    return member;
  }

  async markRemoved(
    tx: DatabaseTransaction,
    familyId: FamilyId,
    memberId: MemberId,
  ): Promise<void> {
    await tx
      .update(familyMembers)
      .set({ removedAt: sql`statement_timestamp()` })
      .where(currentMember(familyId, memberId));
  }

  async listForActiveUser(
    db: NodePgDatabase,
    userId: UserId,
    familyId: FamilyId,
  ): Promise<FamilyMemberSummary[] | null> {
    const rows = await db
      .select({ member: memberSummary })
      .from(users)
      .leftJoin(
        viewer,
        and(
          eq(viewer.userId, users.id),
          eq(viewer.familyId, familyId),
          isNull(viewer.removedAt),
        ),
      )
      .leftJoin(
        familyMembers,
        and(
          eq(familyMembers.familyId, viewer.familyId),
          isNull(familyMembers.removedAt),
        ),
      )
      .where(activeUser(userId))
      .orderBy(
        desc(eq(familyMembers.role, 'owner')),
        familyMembers.joinedAt,
        familyMembers.id,
      );

    // 启用账号没有目标家庭的成员关系时，左连接仍保留一行。
    if (rows.length === 0) return null;
    return rows.flatMap(({ member }) => member ?? []);
  }
}
