import type { FamilyTask } from '@dayweave/contracts';
import type { FamilyId, MemberId } from '@dayweave/contracts/identifiers';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { familyTasks as tasks } from '../../../database/schema/families.js';

export const summary = {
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
export function publicTask<T extends { weekly: FamilyTask['weekly']; handoffTo?: MemberId | null; endTime: string | null }>(row: T) {
  const { weekly, handoffTo, endTime, ...task } = row;
  return { ...task, ...(endTime && { endTime }), ...(weekly && { weekly }), ...(handoffTo && { handoffTo }) };
}

export function byOccurrence(a: FamilyTask, b: FamilyTask) {
  return (a.weekly?.index ?? 0) - (b.weekly?.index ?? 0);
}

export async function listTasks(db: NodePgDatabase, familyId: FamilyId) {
  const rows = await db
    .select(summary)
    .from(tasks)
    .where(and(eq(tasks.familyId, familyId), isNull(tasks.deletedAt)))
    .orderBy(desc(tasks.createdAt), sql`(${tasks.weekly}->>'index')::int`, desc(tasks.taskId));
  return rows.map(publicTask);
}
