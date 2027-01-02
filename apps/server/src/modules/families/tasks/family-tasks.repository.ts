import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  taskAssigneeAt,
  weeklyDates,
  type CreateTaskRequest,
  type FamilyTask,
  type TaskHandoff,
  type WeeklyTimeChange,
  type TaskTrashChange,
} from '@dayweave/contracts';
import type { FamilyId, MemberId, UserId } from '@dayweave/contracts/identifiers';
import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { PgUpdateSetSource } from 'drizzle-orm/pg-core';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TaskChange } from '../persistence/family-unit-of-work.js';
import { familyTasks as tasks } from '../../../database/schema/families.js';
import { recordAssignment, type Schedule } from './assignment-notifications.js';
import { closeRequests, recordHandoff } from './handoff-notifications.js';
import { editTaskSteps } from './edit-task-steps.js';
import { byOccurrence, listTasks, publicTask, summary } from './task-queries.js';
import { replaySubmission, submission } from './task-submission.js';
import { listTrash, moveTask } from './task-trash.js';

// 旧客户端不传结束时间时保留原值，若与新起点不兼容，要求重新核对。
function incompatibleStart(change: { time: string | null; endTime?: string | null | undefined }, end: string | null) {
  return change.endTime === undefined && end !== null && (change.time === null || change.time >= end);
}

export class DrizzleTasksRepository {
  constructor(private readonly db: NodePgDatabase) {}

  async list(familyId: FamilyId) {
    return listTasks(this.db, familyId);
  }

  async trash(familyId: FamilyId, member: MemberId) {
    return listTrash(this.db, familyId, member);
  }

  async move(familyId: FamilyId, member: MemberId, taskId: string, change: TaskTrashChange) {
    return moveTask(this.db, familyId, member, taskId, change);
  }

  async create(familyId: FamilyId, input: CreateTaskRequest, user: UserId, actor: MemberId) {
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
      await recordAssignment(this.db, familyId, actor, task);
      return publicTask(task);
    }

    const others = await this.db.insert(tasks).values(rest).returning(summary);
    return [task, ...others].map(publicTask).sort(byOccurrence);
  }

  async replay(familyId: FamilyId, input: CreateTaskRequest, user: UserId) {
    return replaySubmission(this.db, familyId, input, user);
  }

  async lockForHandoff(familyId: FamilyId, taskId: string) {
    const [task] = await this.db.select(summary).from(tasks)
      .where(and(eq(tasks.familyId, familyId), eq(tasks.taskId, taskId), isNull(tasks.deletedAt)))
      .for('update');
    return task && publicTask(task);
  }

  async setHandoff(familyId: FamilyId, task: FamilyTask, change: TaskHandoff) {
    const handoffTo = change.action === 'request' ? change.recipientId : null;
    const assigneeId = change.action === 'accept' ? task.handoffTo : undefined;
    const [saved] = await this.db.update(tasks)
      .set({ handoffTo, assigneeId, removedSteps: [], version: sql`${tasks.version} + 1` })
      .where(and(eq(tasks.familyId, familyId), eq(tasks.taskId, task.taskId), isNull(tasks.deletedAt)))
      .returning(summary);
    assert(saved, '已锁定的交接记事更新未返回记录');
    const updated = publicTask(saved);
    await recordHandoff(this.db, familyId, change.action === 'request' ? updated : task, change.action);
    return updated;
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
    await closeRequests(this.db, familyId, saved.map((row) => row.taskId));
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

  async update(familyId: FamilyId, taskId: string, change: TaskChange, actor: MemberId) {
    const target = and(eq(tasks.familyId, familyId), eq(tasks.taskId, taskId), isNull(tasks.deletedAt));

    let previous: Schedule | undefined;
    let values: PgUpdateSetSource<typeof tasks>;

    if ('version' in change) {
      // 在成员事务里锁住当前版本，区分家庭内的并发编辑和不可见的记事。
      const [current] = await this.db
        .select({
          version: tasks.version, steps: tasks.steps, removedSteps: tasks.removedSteps,
          date: tasks.date, time: tasks.time, endTime: tasks.endTime, assigneeId: tasks.assigneeId,
        })
        .from(tasks)
        .where(target)
        .for('update');

      if (!current) {
        return;
      }

      if (change.version !== current.version || ('time' in change && incompatibleStart(change, current.endTime))) {
        return 'conflict';
      }

      previous = current;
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

    if (task && !task.handoffTo) {
      await closeRequests(this.db, familyId, [taskId]);

      if (previous) {
        await recordAssignment(this.db, familyId, actor, task, previous);
      }
    }

    return task && publicTask(task);
  }
}
