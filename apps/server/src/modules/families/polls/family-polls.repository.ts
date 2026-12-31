import assert from 'node:assert/strict';
import type { FamilyId, MemberId } from '@dayweave/contracts/identifiers';
import type { CreatePoll } from '@dayweave/contracts/polls';
import { and, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { familyPolls as polls } from '../../../database/schema/polls.js';
import type { StoredPoll } from '../persistence/family-unit-of-work.js';

const target = (familyId: FamilyId, pollId: string) =>
  and(eq(polls.familyId, familyId), eq(polls.pollId, pollId));

export class DrizzlePollsRepository {
  constructor(private readonly db: NodePgDatabase) {}

  list(familyId: FamilyId) {
    return this.db
      .select()
      .from(polls)
      .where(eq(polls.familyId, familyId))
      .orderBy(desc(polls.createdAt), desc(polls.pollId));
  }

  async create(familyId: FamilyId, creatorId: MemberId, draft: CreatePoll) {
    const [created] = await this.db
      .insert(polls)
      .values({ ...draft, familyId, creatorId })
      .onConflictDoNothing()
      .returning();

    // 与并发创建共用同一条记录，重试只读回当前结果。
    return created ?? this.lock(familyId, draft.pollId);
  }

  async lock(familyId: FamilyId, pollId: string) {
    const [poll] = await this.db
      .select()
      .from(polls)
      .where(target(familyId, pollId))
      .for('update');
    return poll;
  }

  async save(familyId: FamilyId, { pollId, votes, closed, scheduledTaskId }: StoredPoll) {
    const [saved] = await this.db
      .update(polls)
      .set({ votes, closed, scheduledTaskId })
      .where(target(familyId, pollId))
      .returning();
    assert(saved, '已锁定的投票更新未返回记录');
    return saved;
  }
}
