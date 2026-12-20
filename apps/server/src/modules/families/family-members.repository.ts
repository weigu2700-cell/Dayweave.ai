import type { FamilyMemberSummary } from '@dayweave/contracts';
import { Injectable } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { alias } from 'drizzle-orm/pg-core';
import { familyMembers, users } from '../../database/schema/families.js';
import { activeUser } from '../users/users.repository.js';

const viewer = alias(familyMembers, 'viewer');

@Injectable()
export class FamilyMembersRepository {
  async listForActiveUser(
    db: NodePgDatabase,
    userId: string,
    familyId: string,
  ): Promise<FamilyMemberSummary[] | null> {
    const rows = await db
      .select({
        member: {
          memberId: familyMembers.id,
          displayName: familyMembers.displayName,
          role: familyMembers.role,
          hasAccount: sql<boolean>`${familyMembers.userId} is not null`,
        },
      })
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
