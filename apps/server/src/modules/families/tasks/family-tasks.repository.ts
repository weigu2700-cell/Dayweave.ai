import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import {
  taskAssigneeAt,
  taskDraftKey,
  weeklyDates,
  type CreateTaskRequest,
  type FamilyTask,
  type WeeklyTimeChange,
  type TaskTrashChange,
} from '@dayweave/contracts';
import type { FamilyId, MemberId, UserId } from '@dayweave/contracts/identifiers';
import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { PgUpdateSetSource } from 'drizzle-orm/pg-core';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TaskChange } from '../persistence/family-unit-of-work.js';
import { familyTasks as tasks } from '../../../database/schema/families.js';
import { editTaskSteps } from './edit-task-steps.js';

const summary = {
  taskId: tasks.taskId,
  version: tasks.version,
  title: tasks.title,
  date: tasks.date,
  time: tasks.time,
  endTime: tasks.endTime,
  category: tasks.category,
  completed: tasks.completed,
  assigneeId: tasks.assigneeId,
  handoffTo: tasks.handoffTo,
  steps: tasks.steps,
  weekly: tasks.weekly,
};

// 省略未使用的可选字段，保留旧响应结构。
function publicTask<T extends { weekly: FamilyTask['weekly']; handoffTo?: MemberId | null; endTime: string | null }>(row: T) {
  const { weekly, handoffTo, endTime, ...task } = row;
  return { ...task, ...(endTime && { endTime }), ...(weekly && { weekly }), ...(handoffTo && { handoffTo }) };
}

// 旧客户端不传结束时间时保留原值，若与新起点不兼容，要求重新核对。
function incompatibleStart(change: { time: string | null; endTime?: string | null | undefined }, end: string | null) {
  return change.endTime === undefined && end !== null && (change.time === null || change.time >= end);
}

function byOccurrence(a: FamilyTask, b: FamilyTask) {
  return (a.weekly?.index ?? 0) - (b.weekly?.index ?? 0);
}

function submission(family: FamilyId, user: UserId, draft: CreateTaskRequest) {
  if (!draft.submissionId) {
    return;
  }

  return {
    submissionKey: createHash('sha256').update([family, user, draft.submissionId].join(':')).digest('hex'),
    draftDigest: createHash('sha256').update(taskDraftKey(draft)).digest('hex'),
  };
}

const expiresAt = sql`${tasks.deletedAt} + interval '720 hours'`;

function visibleTrash(member: MemberId) {
  return and(
    sql`${member}::uuid = ANY(${tasks.trashMembers})`,
    sql`${expiresAt} > clock_timestamp()`,
  );
}

export class DrizzleTasksRepository {
  constructor(private readonly db: NodePgDatabase) {}

  async list(familyId: FamilyId) {
    const rows = await this.db
      .select(summary)
      .from(tasks)
      .where(and(eq(tasks.familyId, familyId), isNull(tasks.deletedAt)))
      .orderBy(desc(tasks.createdAt), sql`(${tasks.weekly}->>'index')::int`, desc(tasks.taskId));
    return rows.map(publicTask);
  }

  async trash(familyId: FamilyId, member: MemberId) {
    const rows = await this.db
      .select({
        taskId: tasks.taskId,
        version: tasks.version,
        title: tasks.title,
        date: tasks.date,
        time: tasks.time,
        endTime: tasks.endTime,
        assigneeId: tasks.assigneeId,
        weekly: tasks.weekly,
        expiresAt: expiresAt.mapWith((value: string) => new Date(value).toISOString()),
      })
      .from(tasks)
      .where(and(eq(tasks.familyId, familyId), visibleTrash(member)))
      .orderBy(desc(tasks.deletedAt), desc(tasks.taskId));
    return rows.map(publicTask);
  }

  async move(familyId: FamilyId, member: MemberId, taskId: string, change: TaskTrashChange) {
    const target = and(
      eq(tasks.familyId, familyId),
      eq(tasks.taskId, taskId),
      change.trashed ? isNull(tasks.deletedAt) : visibleTrash(member),
    );
    const [current] = await this.db
      .select({ version: tasks.version })
      .from(tasks)
      .where(target)
      .for('update');

    if (!current) {
      return;
    }

    if (current.version !== change.version) {
      return 'conflict';
    }

    // 快照只记录本次在户身份。等到行锁后重新核对期限，防止排队期间过期。
    const audience = sql`ARRAY(SELECT id FROM family_members
      WHERE family_id = ${familyId} AND user_id IS NOT NULL AND removed_at IS NULL)`;
    const [task] = await this.db
      .update(tasks)
      .set({
        removedSteps: [],
        handoffTo: null,
        deletedAt: change.trashed ? sql`clock_timestamp()` : null,
        trashMembers: change.trashed ? audience : null,
        version: current.version + 1,
      })
      .where(target)
      .returning(summary);
    return task && publicTask(task);
  }

  async create(familyId: FamilyId, input: CreateTaskRequest, user: UserId) {
    const { steps = [], title, category, date, time, weeklyCount } = input;
    const dates = weeklyCount ? weeklyDates(date, weeklyCount) : [date];
    const seriesId = weeklyCount ? randomUUID() : null;
    const [first, ...rest] = dates.map((day, index) => ({
      familyId, title, category, date: day, time, endTime: input.endTime,
      assigneeId: taskAssigneeAt(input, index),
      steps: steps.map((item) => ({ stepId: randomUUID(), title: item, done: false })),
      weekly: seriesId ? { seriesId, index: index + 1, count: dates.length } : null,
    }));

    if (!first) {
      return;
    }

    // 仅首条占用提交标识，同一成员事务内抢占成功后才写入其余日期。
    const [task] = await this.db
      .insert(tasks)
      .values({ ...first, ...submission(familyId, user, input) })
      .onConflictDoNothing({ target: tasks.submissionKey })
      .returning(summary);

    if (!task) {
      return this.replay(familyId, input, user);
    }

    if (!task.weekly) {
      return publicTask(task);
    }

    const others = await this.db.insert(tasks).values(rest).returning(summary);
    return [task, ...others].map(publicTask).sort(byOccurrence);
  }

  async replay(familyId: FamilyId, input: CreateTaskRequest, user: UserId) {
    const key = submission(familyId, user, input);

    if (!key) {
      return;
    }

    const [task] = await this.db.select(summary).from(tasks).where(and(
      eq(tasks.familyId, familyId),
      eq(tasks.submissionKey, key.submissionKey),
      eq(tasks.draftDigest, key.draftDigest),
      isNull(tasks.deletedAt),
    ));

    if (!task?.weekly) {
      return task && publicTask(task);
    }

    // 在同一快照重新读取所有日期（含首条），任何一次被移除都不能补建。
    const series = await this.db.select(summary).from(tasks).where(and(
      eq(tasks.familyId, familyId),
      sql`${tasks.weekly}->>'seriesId' = ${task.weekly.seriesId}`,
      isNull(tasks.deletedAt),
    ));
    return series.length === input.weeklyCount ? series.map(publicTask).sort(byOccurrence) : undefined;
  }

  async lockForHandoff(familyId: FamilyId, taskId: string) {
    const [task] = await this.db.select(summary).from(tasks)
      .where(and(eq(tasks.familyId, familyId), eq(tasks.taskId, taskId), isNull(tasks.deletedAt)))
      .for('update');
    return task && publicTask(task);
  }

  async setHandoff(familyId: FamilyId, taskId: string, handoffTo: MemberId | null, assigneeId?: MemberId) {
    const [saved] = await this.db.update(tasks)
      .set({ handoffTo, assigneeId, removedSteps: [], version: sql`${tasks.version} + 1` })
      .where(and(eq(tasks.familyId, familyId), eq(tasks.taskId, taskId), isNull(tasks.deletedAt)))
      .returning(summary);
    assert(saved, '已锁定的交接记事更新未返回记录');
    return publicTask(saved);
  }

  async setWeeklyTime(familyId: FamilyId, changes: WeeklyTimeChange) {
    const inputs = new Map(changes.map((change) => [change.taskId, change]));
    const target = and(
      eq(tasks.familyId, familyId),
      inArray(tasks.taskId, [...inputs.keys()]),
      isNull(tasks.deletedAt),
      isNotNull(tasks.date),
      eq(tasks.completed, false),
    );
    // 普通勾选不推进编辑版本。等待行锁后，仍需核对全部目标是否可改。
    const rows = await this.db
      .select({ id: tasks.taskId, version: tasks.version, weekly: tasks.weekly, endTime: tasks.endTime })
      .from(tasks)
      .where(target)
      .orderBy(tasks.taskId)
      .for('update');
    const seriesId = rows[0]?.weekly?.seriesId;

    if (!seriesId || rows.length !== changes.length || rows.some((row) => {
      const input = inputs.get(row.id);
      return !input || row.weekly?.seriesId !== seriesId || input.version !== row.version ||
        incompatibleStart(input, row.endTime);
    })) {
      return;
    }

    const times = changes.map(({ taskId, time }) => sql`when ${taskId} then ${time}`);
    const ends = changes.map(({ taskId, endTime }) =>
      sql`when ${taskId} then ${endTime === undefined ? tasks.endTime : endTime}`,
    );
    const saved = await this.db
      .update(tasks)
      .set({
        endTime: sql`case ${tasks.taskId} ${sql.join(ends, sql` `)} end`,
        time: sql`case ${tasks.taskId} ${sql.join(times, sql` `)} end`,
        version: sql`${tasks.version} + 1`,
        removedSteps: [],
        handoffTo: null,
      })
      .where(target)
      .returning(summary);
    return saved.map(publicTask).sort(byOccurrence);
  }

  async setStep(familyId: FamilyId, taskId: string, stepId: string, done: boolean) {
    const target = and(eq(tasks.familyId, familyId), eq(tasks.taskId, taskId), isNull(tasks.deletedAt));
    // 在成员事务内先取得行锁，再按标识匹配，等待期间即使发生换序也不会勾错。
    const [current] = await this.db.select({ steps: tasks.steps }).from(tasks).where(target).for('update');
    const step = current?.steps.find((item) => item.stepId === stepId);

    if (!current || !step) {
      return;
    }

    step.done = done;
    const [task] = await this.db.update(tasks).set({ steps: current.steps }).where(target).returning(summary);
    return task && publicTask(task);
  }

  async update(familyId: FamilyId, taskId: string, change: TaskChange) {
    const target = and(eq(tasks.familyId, familyId), eq(tasks.taskId, taskId), isNull(tasks.deletedAt));

    let values: PgUpdateSetSource<typeof tasks>;

    if ('version' in change) {
      // 在成员事务里锁住当前版本，区分家庭内的并发编辑和不可见的记事。
      const [current] = await this.db
        .select({ version: tasks.version, steps: tasks.steps, removedSteps: tasks.removedSteps, endTime: tasks.endTime })
        .from(tasks)
        .where(target)
        .for('update');

      if (!current) {
        return;
      }

      if (change.version !== current.version || ('time' in change && incompatibleStart(change, current.endTime))) {
        return 'conflict';
      }

      const update = 'steps' in change
        ? editTaskSteps(current, change)
        : { ...change, removedSteps: [] };

      if (typeof update === 'string') {
        return update;
      }

      values = { ...update, handoffTo: null, version: current.version + 1 };
    } else if (change.completed) {
      // 只有完成时取消了待确认的交接才递增编辑版本。
      values = {
        completed: true,
        handoffTo: null,
        version: sql`${tasks.version} + (${tasks.handoffTo} is not null)::int`,
      };
    } else {
      values = change;
    }

    const [task] = await this.db
      .update(tasks)
      .set(values)
      .where(target)
      .returning(summary);
    return task && publicTask(task);
  }
}
