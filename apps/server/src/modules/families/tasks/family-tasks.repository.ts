import assert from 'node:assert/strict';
import type { CreateTask, TaskTrashChange } from '@dayweave/contracts';
import type { FamilyId, MemberId } from '@dayweave/contracts/identifiers';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TaskChange } from '../persistence/family-unit-of-work.js';
import { familyTasks as tasks } from '../../../database/schema/families.js';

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
        deletedAt: change.trashed ? sql`clock_timestamp()` : null,
        trashMembers: change.trashed ? audience : null,
        version: current.version + 1,
      })
      .where(target)
      .returning(summary);
    return task;
  }

  async create(familyId: FamilyId, { steps = [], ...draft }: CreateTask) {
    const checklist = steps.map((title) => ({ title, done: false }));
    const [task] = await this.db
      .insert(tasks)
      .values({ familyId, ...draft, steps: checklist })
      .returning(summary);
    assert(task, '记事写入未返回记录');
    return task;
  }

  async setStep(familyId: FamilyId, taskId: string, index: number, done: boolean) {
    // 子项顺序创建后固定，原子更新这一项，避免覆盖其他成员刚勾选的子项。
    const [task] = await this.db
      .update(tasks)
      .set({
        steps: sql`jsonb_set(${tasks.steps}, ARRAY[${index}::text, 'done'], to_jsonb(${done}::boolean), false)`,
      })
      .where(
        and(
          eq(tasks.familyId, familyId),
          eq(tasks.taskId, taskId),
          isNull(tasks.deletedAt),
          sql`jsonb_array_length(${tasks.steps}) > ${index}`,
        ),
      )
      .returning(summary);
    return task;
  }

  async update(familyId: FamilyId, taskId: string, change: TaskChange) {
    const target = and(eq(tasks.familyId, familyId), eq(tasks.taskId, taskId), isNull(tasks.deletedAt));

    let values: Partial<typeof tasks.$inferInsert> = change;

    if ('version' in change) {
      // 在成员事务里锁住当前版本，区分家庭内的并发编辑和不可见的记事。
      const [current] = await this.db
        .select({ version: tasks.version, steps: tasks.steps })
        .from(tasks)
        .where(target)
        .for('update');

      if (!current) {
        return;
      }

      if (change.version !== current.version) {
        return 'conflict';
      }

      if ('stepTitles' in change) {
        const { stepTitles, ...fields } = change;

        if (stepTitles.length !== current.steps.length) {
          return 'invalid-steps';
        }

        // 勾选不改变编辑版本，改名时沿用等到行锁之后读到的最新勾选状态。
        const steps = stepTitles.map((title, index) => {
          const step = current.steps[index];
          assert(step);
          return { title, done: step.done };
        });

        values = { ...fields, steps };
      }
    }

    const [task] = await this.db
      .update(tasks)
      .set('version' in change ? { ...values, version: change.version + 1 } : change)
      .where(target)
      .returning(summary);
    return task;
  }
}
