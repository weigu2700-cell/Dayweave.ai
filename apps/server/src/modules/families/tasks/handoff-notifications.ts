import assert from 'node:assert/strict';
import type { FamilyTask, TaskHandoff } from '@dayweave/contracts';
import type { FamilyId } from '@dayweave/contracts/identifiers';
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { familyNotifications as inbox } from '../../../database/schema/families.js';

type ClosedStatus = Exclude<typeof inbox.$inferSelect.status, 'pending'>;
const now = sql`statement_timestamp()`;

// 与业务写入共享事务，持有对应记事的行锁后才关闭请求，保留首次已读时间。
export async function closeRequests(
  db: NodePgDatabase,
  familyId: FamilyId,
  ids: string[],
  status: ClosedStatus = 'invalid',
) {
  if (ids.length) {
    await db.update(inbox)
      .set({ status, closedAt: now, readAt: sql`coalesce(${inbox.readAt}, ${now})` })
      .where(and(eq(inbox.familyId, familyId), inArray(inbox.taskId, ids), eq(inbox.status, 'pending')));
  }
}

export async function recordHandoff(
  db: NodePgDatabase,
  familyId: FamilyId,
  task: FamilyTask,
  action: TaskHandoff['action'],
) {
  const { taskId, assigneeId, handoffTo, version } = task;
  assert(assigneeId, '交接发起人缺失');

  if (action === 'request') {
    assert(handoffTo, '交接接收人缺失');
    await db.insert(inbox).values({
      familyId, taskId, actorId: assigneeId, recipientId: handoffTo, requestVersion: version,
      kind: 'request', status: 'pending',
    });
    return;
  }

  assert(handoffTo, '原交接接收人缺失');
  const status = action === 'accept' ? 'accepted' : action === 'reject' ? 'rejected' : 'withdrawn';
  await closeRequests(db, familyId, [taskId], status);

  if (status !== 'withdrawn') {
    // 存量请求没有收件记录，仍按锁定时的版本向原负责人发送本次处理结果。
    await db.insert(inbox).values({
      familyId, taskId, actorId: handoffTo, recipientId: assigneeId, requestVersion: version,
      kind: status, status, closedAt: now,
    });
  }
}
