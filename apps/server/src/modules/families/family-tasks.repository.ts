import assert from 'node:assert/strict';
import type { TaskDraft } from '@dayweave/contracts';
import type { FamilyId } from '@dayweave/contracts/identifiers';
import { and, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { familyTasks as tasks } from '../../database/schema/families.js';

const summary = {
  taskId: tasks.taskId,
  title: tasks.title,
  date: tasks.date,
  category: tasks.category,
  completed: tasks.completed,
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

  async create(familyId: FamilyId, draft: TaskDraft) {
    const [task] = await this.db
      .insert(tasks)
      .values({ familyId, ...draft })
      .returning(summary);
    assert(task, '记事写入未返回记录');
    return task;
  }

  async setCompleted(familyId: FamilyId, taskId: string, completed: boolean) {
    const [task] = await this.db
      .update(tasks)
      .set({ completed })
      .where(and(eq(tasks.familyId, familyId), eq(tasks.taskId, taskId)))
      .returning(summary);
    return task;
  }
}
