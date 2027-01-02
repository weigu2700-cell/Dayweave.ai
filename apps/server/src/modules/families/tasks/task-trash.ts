import type { TaskTrashChange } from '@dayweave/contracts';
import type { FamilyId, MemberId } from '@dayweave/contracts/identifiers';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { familyTasks as tasks } from '../../../database/schema/families.js';
import { closeRequests } from './handoff-notifications.js';
import { publicTask, summary } from './task-queries.js';

const expiresAt = sql`${tasks.deletedAt} + interval '720 hours'`;

function visibleTrash(member: MemberId) {
  return and(
    sql`${member}::uuid = ANY(${tasks.trashMembers})`,
    sql`${expiresAt} > clock_timestamp()`,
  );
}

export async function listTrash(db: NodePgDatabase, familyId: FamilyId, member: MemberId) {
  const rows = await db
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

export async function moveTask(db: NodePgDatabase, familyId: FamilyId, member: MemberId, taskId: string, change: TaskTrashChange) {
  const target = and(
    eq(tasks.familyId, familyId),
    eq(tasks.taskId, taskId),
    change.trashed ? isNull(tasks.deletedAt) : visibleTrash(member),
  );
  const [current] = await db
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
  const [task] = await db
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

  if (task && change.trashed) {
    await closeRequests(db, familyId, [taskId]);
  }

  return task && publicTask(task);
}
