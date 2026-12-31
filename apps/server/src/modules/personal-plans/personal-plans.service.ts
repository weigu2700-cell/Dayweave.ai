import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { UserId } from '@dayweave/contracts/identifiers';
import type { NewPersonalPlan } from '@dayweave/contracts/personal-plans';
import { and, desc, eq } from 'drizzle-orm';
import { Database } from '../../database/database.provider.js';
import { personalPlans as plans } from '../../database/schema/personal-plans.js';

const fields = {
  planId: plans.planId, title: plans.title, date: plans.date, time: plans.time, completed: plans.completed,
};

// 标识只在当前账号内唯一，读取重试结果和修改状态都必须带上本人身份。
function owned(user: UserId, id: string) {
  return and(eq(plans.userId, user), eq(plans.planId, id));
}

@Injectable()
export class PersonalPlansService {
  constructor(private readonly database: Database) {}

  list(user: UserId) {
    return this.database.db.select(fields).from(plans)
      .where(eq(plans.userId, user)).orderBy(desc(plans.createdAt), desc(plans.planId));
  }

  async create(user: UserId, draft: NewPersonalPlan) {
    const db = this.database.db;
    const [created] = await db.insert(plans).values({ ...draft, userId: user })
      .onConflictDoNothing().returning(fields);

    if (created) {
      return created;
    }

    const [saved] = await db.select(fields).from(plans).where(owned(user, draft.planId));

    if (!saved || saved.title !== draft.title || saved.date !== draft.date || saved.time !== draft.time) {
      throw new ConflictException();
    }

    return saved;
  }

  async setCompleted(user: UserId, id: string, completed: boolean) {
    const [saved] = await this.database.db.update(plans).set({ completed })
      .where(owned(user, id)).returning(fields);

    if (!saved) {
      throw new NotFoundException();
    }

    return saved;
  }
}
