import { createHash } from 'node:crypto';
import { taskDraftKey, type CreateTaskRequest } from '@dayweave/contracts';
import type { FamilyId, UserId } from '@dayweave/contracts/identifiers';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { familyTasks as tasks } from '../../../database/schema/families.js';
import { byOccurrence, publicTask, summary } from './task-queries.js';

export function submission(family: FamilyId, user: UserId, draft: CreateTaskRequest) {
  if (!draft.submissionId) {
    return;
  }

  return {
    submissionKey: createHash('sha256').update([family, user, draft.submissionId].join(':')).digest('hex'),
    draftDigest: createHash('sha256').update(taskDraftKey(draft)).digest('hex'),
  };
}

export async function replaySubmission(db: NodePgDatabase, familyId: FamilyId, input: CreateTaskRequest, user: UserId) {
  const key = submission(familyId, user, input);

  if (!key) {
    return;
  }

  const [task] = await db.select(summary).from(tasks).where(and(
    eq(tasks.familyId, familyId),
    eq(tasks.submissionKey, key.submissionKey),
    eq(tasks.draftDigest, key.draftDigest),
    isNull(tasks.deletedAt),
  ));

  if (!task?.weekly) {
    return task && publicTask(task);
  }

  // 在同一快照重新读取所有日期（含首条），任何一次被移除都不能补建。
  const series = await db.select(summary).from(tasks).where(and(
    eq(tasks.familyId, familyId),
    sql`${tasks.weekly}->>'seriesId' = ${task.weekly.seriesId}`,
    isNull(tasks.deletedAt),
  ));
  return series.length === input.weeklyCount ? series.map(publicTask).sort(byOccurrence) : undefined;
}
