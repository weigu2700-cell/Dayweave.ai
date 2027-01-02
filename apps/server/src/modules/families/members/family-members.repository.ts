import assert from 'node:assert/strict';
import type {
  UserId,
  FamilyId,
  MemberId,
} from '@dayweave/contracts/identifiers';
import type { FamilyMemberSummary, FamilyRole } from '@dayweave/contracts';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { alias } from 'drizzle-orm/pg-core';
import {
  familyMembers,
  familyTasks,
  users,
} from '../../../database/schema/families.js';
import { familyPolls } from '../../../database/schema/polls.js';
import { closeRequests } from '../tasks/handoff-notifications.js';
import { activeUser } from '../../users/users.repository.js';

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

export class DrizzleMembersRepository {
  constructor(private readonly db: NodePgDatabase) {}

  async findForShare(
    userId: UserId,
    familyId: FamilyId,
  ): Promise<{ memberId: MemberId; role: FamilyRole } | undefined> {
    const rows = await this.db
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
    familyId: FamilyId,
    displayName: string,
  ): Promise<FamilyMemberSummary> {
    const [member] = await this.db
      .insert(familyMembers)
      .values({ familyId, displayName, userId: null, role: 'member' })
      .returning(memberSummary);
    assert(member, '数据库写入未返回记录');
    return member;
  }

  async join(
    familyId: FamilyId,
    userId: UserId,
    displayName: string,
  ): Promise<MemberId | undefined> {
    const [member] = await this.db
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
    userId: UserId,
    familyId: FamilyId,
    memberIds: MemberId[],
  ): Promise<{
    actor: FamilyMemberSummary | undefined;
    members: Map<MemberId, FamilyMemberSummary>;
  }> {
    // 改名、移除和分配均按成员 ID 加锁，轮值顺序不能改变锁序。
    const rows = await this.db
      .select({ member: memberSummary, userId: familyMembers.userId })
      .from(familyMembers)
      .where(
        and(
          eq(familyMembers.familyId, familyId),
          isNull(familyMembers.removedAt),
          or(eq(familyMembers.userId, userId), inArray(familyMembers.id, memberIds)),
        ),
      )
      .orderBy(familyMembers.id)
      // 成员主键不变。允许交接结果写入时检查成员外键，避免离组持有成员锁反等记事锁。
      .for('no key update');
    return {
      actor: rows.find((row) => row.userId === userId)?.member,
      members: new Map(rows.map(({ member }) => [member.memberId, member])),
    };
  }

  async updateDisplayName(
    familyId: FamilyId,
    memberId: MemberId,
    displayName: string,
  ): Promise<FamilyMemberSummary> {
    const [member] = await this.db
      .update(familyMembers)
      .set({ displayName })
      .where(currentMember(familyId, memberId))
      .returning(memberSummary);
    assert(member, '数据库写入未返回记录');
    return member;
  }

  async markRemoved(familyId: FamilyId, memberId: MemberId): Promise<void> {
    await this.db
      .update(familyMembers)
      .set({ removedAt: sql`statement_timestamp()` })
      .where(currentMember(familyId, memberId));

    // 与批量改时保持相同的记事锁序，避免同时解除多次轮值时相互等待。
    const assigned = and(
      eq(familyTasks.familyId, familyId),
      or(eq(familyTasks.assigneeId, memberId), eq(familyTasks.handoffTo, memberId)),
    );
    await this.db
      .select({ id: familyTasks.taskId })
      .from(familyTasks)
      .where(assigned)
      .orderBy(familyTasks.taskId)
      .for('update');

    const changed = await this.db
      .update(familyTasks)
      .set({
        // 仅接收人离组时，原负责人仍然负责。
        assigneeId: sql`nullif(${familyTasks.assigneeId}, ${memberId})`,
        handoffTo: null,
        removedSteps: [],
        version: sql`${familyTasks.version} + 1`,
      })
      .where(assigned)
      .returning({ id: familyTasks.taskId });
    await closeRequests(this.db, familyId, changed.map((task) => task.id));

    // 按投票 ID 锁定进行中的票，结束先提交则保留冻结的结果。
    const voted = and(
      eq(familyPolls.familyId, familyId),
      eq(familyPolls.closed, false),
      sql`${familyPolls.votes} ? ${memberId}`,
    );
    await this.db
      .select({ id: familyPolls.pollId })
      .from(familyPolls)
      .where(voted)
      .orderBy(familyPolls.pollId)
      .for('update');

    await this.db
      .update(familyPolls)
      .set({ votes: sql`${familyPolls.votes} - ${memberId}::text` })
      .where(voted);
  }

  async listForActiveUser(
    userId: UserId,
    familyId: FamilyId,
  ): Promise<FamilyMemberSummary[] | null> {
    const rows = await this.db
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
    if (rows.length === 0) {
      return null;
    }

    return rows.flatMap(({ member }) => member ?? []);
  }
}
