import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UserId } from '@dayweave/contracts/identifiers';
import type { ChangePersonalPlan, NewPersonalPlan } from '@dayweave/contracts/personal-plans';
import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import { Database } from '../../database/database.provider.js';
import { personalPlans as plans } from '../../database/schema/personal-plans.js';

const fields = {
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
