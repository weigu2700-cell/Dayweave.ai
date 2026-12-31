import type { UserId } from '@dayweave/contracts/identifiers';
import type { GoalProgress, NewGoal } from '@dayweave/contracts/personal-goals';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { Database } from '../../database/database.provider.js';
import { personalGoals as goals } from '../../database/schema/personal-goals.js';

const fields = {
  goalId: goals.goalId,
  title: goals.title,
  deadline: goals.deadline,
  estimatedMinutes: goals.estimatedMinutes,
  completedMinutes: goals.completedMinutes,
  version: goals.version,
};

function owned(user: UserId, id: string) {
  return and(eq(goals.userId, user), eq(goals.goalId, id));
}

@Injectable()
export class PersonalGoalsService {
  constructor(private readonly database: Database) {}

  list(user: UserId) {
    return this.database.db.select(fields).from(goals).where(eq(goals.userId, user))
      .orderBy(desc(goals.createdAt), desc(goals.goalId));
  }

  async create(user: UserId, draft: NewGoal) {
    const db = this.database.db;
    const [created] = await db.insert(goals).values({ ...draft, userId: user })
      .onConflictDoNothing().returning(fields);

    if (created) {
      return created;
    }

    // 创建字段不可修改。同一提交重试返回最新进度，不能把累计时长清零。
    const [saved] = await db.select(fields).from(goals).where(owned(user, draft.goalId));

    if (!saved || saved.title !== draft.title || saved.deadline !== draft.deadline ||
      saved.estimatedMinutes !== draft.estimatedMinutes) {
      throw new ConflictException();
    }

    return saved;
  }

  async update(user: UserId, id: string, change: GoalProgress) {
    const db = this.database.db;
    const [updated] = await db.update(goals)
      .set({ completedMinutes: change.completedMinutes, version: sql`${goals.version} + 1` })
      .where(and(owned(user, id), eq(goals.version, change.version))).returning(fields);

    if (updated) {
      return updated;
    }

    const [saved] = await db.select({ id: goals.goalId }).from(goals).where(owned(user, id));

    if (!saved) {
      throw new NotFoundException();
    }

    throw new ConflictException();
  }
}
