import type { FamilyMemberSummary, FamilyRole } from '@dayweave/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { alias } from 'drizzle-orm/pg-core';
import type { DatabaseTransaction } from '../../database/database.provider.js';
import { familyMembers, users } from '../../database/schema/families.js';
import { activeUser } from '../users/users.repository.js';

const viewer = alias(familyMembers, 'viewer');
const memberSummary = {
  memberId: familyMembers.id,
  displayName: familyMembers.displayName,
  role: familyMembers.role,
  hasAccount: sql<boolean>`${familyMembers.userId} is not null`,
};

@Injectable()
export class FamilyMembersRepository {
  async findRoleForShare(
    tx: DatabaseTransaction,
    userId: string,
    familyId: string,
  ): Promise<FamilyRole | undefined> {
    const rows = await tx
      .select({ role: familyMembers.role })
      .from(familyMembers)
      .where(
        and(
          eq(familyMembers.userId, userId),
          eq(familyMembers.familyId, familyId),
        ),
      )
      .for('share');
    return rows.at(0)?.role;
  }

  async addUnlinkedMember(
    tx: DatabaseTransaction,
    familyId: string,
    displayName: string,
  ): Promise<FamilyMemberSummary> {
    const [member] = await tx
      .insert(familyMembers)
      .values({ familyId, displayName, userId: null, role: 'member' })
      .returning(memberSummary);
    return member;
  }

  async lockForRename(
    tx: DatabaseTransaction,
    userId: string,
    familyId: string,
    memberId: string,
  ): Promise<{
    actor: FamilyMemberSummary | undefined;
    target: FamilyMemberSummary | undefined;
  }> {
    // 按成员 ID 加锁，互相修改时保持相同顺序，修改本人时仅锁一行。
    const rows = await tx
      .select({ member: memberSummary, userId: familyMembers.userId })
      .from(familyMembers)
      .where(
        and(
          eq(familyMembers.familyId, familyId),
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
    familyId: string,
    memberId: string,
    displayName: string,
  ): Promise<FamilyMemberSummary> {
    const [member] = await tx
      .update(familyMembers)
      .set({ displayName })
      .where(
        and(
          eq(familyMembers.familyId, familyId),
          eq(familyMembers.id, memberId),
        ),
      )
      .returning(memberSummary);
    return member;
  }

  async listForActiveUser(
    db: NodePgDatabase,
    userId: string,
    familyId: string,
  ): Promise<FamilyMemberSummary[] | null> {
    const rows = await db
      .select({ member: memberSummary })
      .from(users)
      .leftJoin(
        viewer,
        and(eq(viewer.userId, users.id), eq(viewer.familyId, familyId)),
      )
      .leftJoin(familyMembers, eq(familyMembers.familyId, viewer.familyId))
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
