import assert from 'node:assert/strict';
import type {
  UserId,
  FamilyId,
  MemberId,
} from '@dayweave/contracts/identifiers';
import type { FamilyRole, FamilySummary } from '@dayweave/contracts';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  families,
  familyMembers,
  users,
} from '../../database/schema/families.js';
import { activeUser } from '../users/users.repository.js';

export class DrizzleFamiliesRepository {
  constructor(private readonly db: NodePgDatabase) {}

  async create(name: string): Promise<{ id: FamilyId }> {
    const [family] = await this.db
      .insert(families)
      .values({ name })
      .returning({ id: families.id });
    assert(family, '数据库写入未返回记录');
    return family;
  }

  async addOwner(owner: {
    familyId: FamilyId;
    userId: UserId;
    displayName: string;
  }): Promise<{ id: MemberId }> {
    const [member] = await this.db
      .insert(familyMembers)
      .values({ ...owner, role: 'owner' })
      .returning({ id: familyMembers.id });
    assert(member, '数据库写入未返回记录');
    return member;
  }

  async findForActiveUser(
    userId: UserId,
    familyId?: FamilyId,
  ): Promise<FamilySummary[] | null> {
    const target =
      familyId === undefined ? undefined : eq(familyMembers.familyId, familyId);
    const rows = await this.db
      .select({
        family: { familyId: families.id, name: families.name },
        member: {
          memberId: familyMembers.id,
          displayName: familyMembers.displayName,
          role: familyMembers.role,
        },
      })
      .from(users)
      .leftJoin(
        familyMembers,
        and(
          eq(familyMembers.userId, users.id),
          isNull(familyMembers.removedAt),
          target,
        ),
      )
      .leftJoin(families, eq(families.id, familyMembers.familyId))
      .where(activeUser(userId))
      .orderBy(desc(familyMembers.joinedAt), familyMembers.familyId);

    // 左连接保留启用账号，即使没有匹配的成员关系。
    if (rows.length === 0) return null;
    return rows.flatMap(({ family, member }) =>
      family && member ? [{ ...family, ...member }] : [],
    );
  }

  async findRoleForActiveUser(
    userId: UserId,
    familyId: FamilyId,
  ): Promise<FamilyRole | undefined> {
    const rows = await this.db
      .select({ role: familyMembers.role })
      .from(familyMembers)
      .innerJoin(users, eq(users.id, familyMembers.userId))
      .where(
        and(
          activeUser(userId),
          eq(familyMembers.familyId, familyId),
          isNull(familyMembers.removedAt),
        ),
      );
    return rows.at(0)?.role;
  }
}
