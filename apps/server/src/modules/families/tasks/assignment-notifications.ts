import type { FamilyId, MemberId } from '@dayweave/contracts/identifiers';
import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { familyMembers as members, familyNotifications, familyTasks } from '../../../database/schema/families.js';

type Task = typeof familyTasks.$inferSelect;
export type Schedule = Pick<Task, 'assigneeId' | 'date' | 'time' | 'endTime'>;
type Event = 'assigned' | 'unassigned' | 'rescheduled';

// 在单次记事写入的事务内调用。换人同时改期只通知一次，交接接受另走交接结果。
export async function recordAssignment(
  db: NodePgDatabase,
  familyId: FamilyId,
  actorId: MemberId,
  task: Schedule & Pick<Task, 'taskId' | 'version'>,
  before?: Schedule,
) {
  const events = new Map<MemberId, Event>();

  if (before?.assigneeId !== task.assigneeId) {
    if (before?.assigneeId) {
      events.set(before.assigneeId, 'unassigned');
    }

    if (task.assigneeId) {
      events.set(task.assigneeId, 'assigned');
    }
  } else if (before && task.assigneeId &&
    (before.date !== task.date || before.time !== task.time || before.endTime !== task.endTime)) {
    events.set(task.assigneeId, 'rescheduled');
  }

  events.delete(actorId);

  if (!events.size) {
    return;
  }

  const recipients = await db.select({ id: members.id }).from(members).where(and(
    eq(members.familyId, familyId), inArray(members.id, [...events.keys()]),
    isNull(members.removedAt), isNotNull(members.userId),
  ));

  const rows = recipients.flatMap(({ id }) => {
    const kind = events.get(id);
    return kind ? [{
      familyId, actorId, recipientId: id, taskId: task.taskId, requestVersion: task.version,
      kind, status: kind, closedAt: sql`statement_timestamp()`,
    }] : [];
  });

  if (rows.length) {
    await db.insert(familyNotifications).values(rows);
  }
}
