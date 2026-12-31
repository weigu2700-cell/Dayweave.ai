import assert from 'node:assert/strict';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UserId } from '@dayweave/contracts/identifiers';
import type { ChangePersonalPlan, NewPersonalPlan, ShareChange } from '@dayweave/contracts/personal-plans';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { Database } from '../../database/database.provider.js';
import { familyMembers as members } from '../../database/schema/families.js';
import { personalPlans as plans, planShares as shares } from '../../database/schema/personal-plans.js';

export const fields = {
  planId: plans.planId,
  title: plans.title,
  date: plans.date,
  time: plans.time,
  completed: plans.completed,
  version: plans.version,
  trashedAt: plans.trashedAt,
};

// 标识只在当前账号内唯一，读取重试结果和修改状态都必须带上本人身份。
function owned(user: UserId, id: string) {
  return and(eq(plans.userId, user), eq(plans.planId, id));
}

function sharedPlan(user: UserId, id: string) {
  return and(eq(shares.userId, user), eq(shares.planId, id));
}

const active = isNull(plans.trashedAt);
const deadline = sql`${plans.trashedAt} + interval '720 hours'`;
const recoverable = sql`${deadline} > clock_timestamp()`;

function updates(change: ChangePersonalPlan) {
  if ('trashed' in change) {
    return { trashedAt: change.trashed ? sql`clock_timestamp()` : null };
  }

  if ('completed' in change) {
    return { completed: change.completed };
  }

  return { title: change.title, date: change.date, time: change.time };
}

@Injectable()
export class PersonalPlansService {
  constructor(private readonly database: Database) {}

  list(user: UserId, trash = false) {
    return this.database.db
      .select(trash ? {
        ...fields,
        remainingMs: sql`extract(epoch from (${deadline} - statement_timestamp())) * 1000`.mapWith(Number),
      } : fields)
      .from(plans)
      .where(and(eq(plans.userId, user), trash ? recoverable : active))
      .orderBy(desc(trash ? plans.trashedAt : plans.createdAt), desc(plans.planId));
  }

  async create(user: UserId, draft: NewPersonalPlan) {
    const db = this.database.db;
    const [created] = await db
      .insert(plans)
      .values({ ...draft, userId: user, original: draft })
      .onConflictDoNothing()
      .returning(fields);

    if (created) {
      return created;
    }

    // 比较原始输入，避免把后续编辑当成重试冲突。已删除的内容不能透过重试读回。
    const [saved] = await db
      .select(fields)
      .from(plans)
      .where(and(owned(user, draft.planId), active, eq(plans.original, draft)));

    if (!saved) {
      throw new ConflictException();
    }

    return saved;
  }

  share(user: UserId, input: ShareChange) {
    const { planId, version, senderId, recipientId, scope } = input;
    const target = and(owned(user, planId), active);

    return this.database.db.transaction(async (tx) => {
      const [plan] = await tx.select(fields).from(plans).where(target).for('update');

      if (!plan) {
        throw new NotFoundException();
      }

      if (plan.version !== version) {
        throw new ConflictException();
      }

      // 和离组流程按相同顺序锁住双方，校验通过后成员关系须保持到授权提交。
      const pair = await tx.select({
        id: members.id, familyId: members.familyId, userId: members.userId,
      }).from(members)
        .where(and(inArray(members.id, [senderId, recipientId]), isNull(members.removedAt)))
        .orderBy(members.id)
        .for('share');
      const sender = pair.find((row) => row.id === senderId);
      const recipient = pair.find((row) => row.id === recipientId);

      if (
        sender?.userId !== user ||
        !recipient?.userId ||
        recipient.userId === user ||
        recipient.familyId !== sender.familyId
      ) {
        throw new NotFoundException();
      }

      if (scope?.mode === 'busy' && (!plan.date || !plan.time)) {
        throw new BadRequestException();
      }

      if (scope) {
        await tx.insert(shares)
          .values({ userId: user, planId, familyId: sender.familyId, senderId, recipientId, scope })
          .onConflictDoUpdate({
            target: [shares.userId, shares.planId, shares.senderId, shares.recipientId],
            set: { scope },
          });
      } else {
        await tx.delete(shares).where(and(
          sharedPlan(user, planId), eq(shares.senderId, senderId), eq(shares.recipientId, recipientId),
        ));
      }

      const [saved] = await tx.update(plans).set({ version: version + 1 })
        .where(target).returning(fields);
      assert(saved, '数据库未返回已加锁的个人计划');
      return saved;
    });
  }

  change(user: UserId, id: string, change: ChangePersonalPlan) {
    const target = owned(user, id);
    const restore = 'trashed' in change && !change.trashed;

    return this.database.db.transaction(async (tx) => {
      // 先等到锁再核对恢复期限，防止请求在排队期间过期。
      const [current] = await tx.select({ version: plans.version })
        .from(plans).where(target).for('update');

      if (!current) {
        throw new NotFoundException();
      }

      const [saved] = await tx.update(plans)
        .set({ ...updates(change), version: current.version + 1 })
        .where(and(target, eq(plans.version, change.version), restore ? recoverable : active))
        .returning(fields);

      if (saved) {
        // 真正撤销授权，恢复计划或重新填写时间时不再自动分享。
        if (saved.trashedAt) {
          await tx.delete(shares).where(sharedPlan(user, id));
        } else if ('time' in change && !saved.time) {
          await tx.delete(shares).where(and(sharedPlan(user, id), sql`${shares.scope}->>'mode' = 'busy'`));
        }

        return saved;
      }

      const [visible] = await tx.select({ version: plans.version })
        .from(plans).where(and(target, or(active, recoverable)));

      if (!visible) {
        throw new NotFoundException();
      }

      throw new ConflictException();
    });
  }
}
