import assert from 'node:assert/strict';
import type { CreateTask } from '@dayweave/contracts';
import type { FamilyId } from '@dayweave/contracts/identifiers';
import { and, desc, eq, sql } from 'drizzle-orm';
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

export class DrizzleTasksRepository {
  constructor(private readonly db: NodePgDatabase) {}

  list(familyId: FamilyId) {
    return this.db
      .select(summary)
      .from(tasks)
      .where(eq(tasks.familyId, familyId))
      .orderBy(desc(tasks.createdAt), desc(tasks.taskId));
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
          sql`jsonb_array_length(${tasks.steps}) > ${index}`,
        ),
      )
      .returning(summary);
    return task;
  }

  async update(familyId: FamilyId, taskId: string, change: TaskChange) {
    const target = and(eq(tasks.familyId, familyId), eq(tasks.taskId, taskId));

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
