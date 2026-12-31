import { createHash, randomUUID } from 'node:crypto';
import { taskDraftKey, type CreateTaskRequest, type TaskTrashChange } from '@dayweave/contracts';
import type { FamilyId, MemberId, UserId } from '@dayweave/contracts/identifiers';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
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
  category: tasks.category,
  completed: tasks.completed,
  assigneeId: tasks.assigneeId,
  steps: tasks.steps,
};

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

  list(familyId: FamilyId) {
    return this.db
      .select(summary)
      .from(tasks)
      .where(and(eq(tasks.familyId, familyId), isNull(tasks.deletedAt)))
      .orderBy(desc(tasks.createdAt), desc(tasks.taskId));
  }

  trash(familyId: FamilyId, member: MemberId) {
    return this.db
      .select({
        taskId: tasks.taskId,
        version: tasks.version,
        title: tasks.title,
        date: tasks.date,
        time: tasks.time,
        assigneeId: tasks.assigneeId,
        expiresAt: expiresAt.mapWith((value: string) => new Date(value).toISOString()),
      })
      .from(tasks)
      .where(and(eq(tasks.familyId, familyId), visibleTrash(member)))
      .orderBy(desc(tasks.deletedAt), desc(tasks.taskId));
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
        deletedAt: change.trashed ? sql`clock_timestamp()` : null,
        trashMembers: change.trashed ? audience : null,
        version: current.version + 1,
      })
      .where(target)
      .returning(summary);
    return task;
  }

  async create(familyId: FamilyId, input: CreateTaskRequest, user: UserId) {
    const { steps = [], title, category, date, time, assigneeId } = input;
    const checklist = steps.map((item) => ({ stepId: randomUUID(), title: item, done: false }));
    const [task] = await this.db
      .insert(tasks)
      .values({ familyId, title, category, date, time, assigneeId, steps: checklist, ...submission(familyId, user, input) })
      .onConflictDoNothing({ target: tasks.submissionKey })
      .returning(summary);

    // 唯一键等待并发事务提交后，下一条语句才能看到对方的记录。
    return task ?? this.replay(familyId, input, user);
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
    return task;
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
    return task;
  }

  async update(familyId: FamilyId, taskId: string, change: TaskChange) {
    const target = and(eq(tasks.familyId, familyId), eq(tasks.taskId, taskId), isNull(tasks.deletedAt));

    let values: Partial<typeof tasks.$inferInsert>;

    if ('version' in change) {
      // 在成员事务里锁住当前版本，区分家庭内的并发编辑和不可见的记事。
      const [current] = await this.db
        .select({ version: tasks.version, steps: tasks.steps, removedSteps: tasks.removedSteps })
        .from(tasks)
        .where(target)
        .for('update');

      if (!current) {
        return;
      }

      if (change.version !== current.version) {
        return 'conflict';
      }

      const update = 'steps' in change
        ? editTaskSteps(current, change)
        : { ...change, removedSteps: [] };

      if (typeof update === 'string') {
        return update;
      }

      values = { ...update, version: current.version + 1 };
    } else {
      values = change;
    }

    const [task] = await this.db
      .update(tasks)
      .set(values)
      .where(target)
      .returning(summary);
    return task;
  }
}
