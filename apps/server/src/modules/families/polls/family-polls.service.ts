import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import type { FamilyRole } from '@dayweave/contracts';
import type { MemberId, UserId } from '@dayweave/contracts/identifiers';
import {
  type CreatePoll,
  type FamilyPoll,
  type PollChange,
  type PollSchedule,
  winningDates,
} from '@dayweave/contracts/polls';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { FamilyMembersService } from '../members/family-members.service.js';
import type { StoredPoll } from '../persistence/family-unit-of-work.js';

function canManage(poll: StoredPoll, member: MemberId, role: FamilyRole) {
  return poll.creatorId === member || role === 'owner';
}

function summary(poll: StoredPoll, member: MemberId, role: FamilyRole): FamilyPoll {
  // 只返回汇总和本人的选择，禁止下发成员投票明细。
  const { pollId, title, dates, closed, votes } = poll;
  const choices = Object.values(votes);
  const manager = canManage(poll, member, role);
  const scheduled = poll.scheduledTaskId !== null;
  return {
    pollId, title, dates, closed,
    counts: dates.map((date) => choices.filter((choice) => choice === date).length),
    choice: votes[member] ?? null,
    canClose: manager && !closed,
    scheduled,
    canSchedule: manager && closed && choices.length > 0 && !scheduled,
  };
}

@Injectable()
export class FamilyPollsService {
  constructor(private readonly members: FamilyMembersService) {}

  list(user: UserId, family: string) {
    return this.members.withMember(user, family, async (tx, id, member, role) => {
      const polls = await tx.polls.list(id);
      return polls.map((poll) => summary(poll, member, role));
    });
  }

  create(user: UserId, family: string, draft: CreatePoll) {
    return this.members.withMember(user, family, async (tx, id, member, role) => {
      const poll = await tx.polls.create(id, member, draft);

      if (
        !poll || poll.creatorId !== member ||
        poll.title !== draft.title || !isDeepStrictEqual(poll.dates, draft.dates)
      ) {
        throw new ConflictException();
      }

      return summary(poll, member, role);
    });
  }

  schedule(user: UserId, family: string, pollId: string, schedule: PollSchedule) {
    const targets = schedule.assigneeId ? [schedule.assigneeId] : [];

    return this.members.withTargetMembers(user, family, targets, async (tx, id, member, role) => {
      const poll = await tx.polls.lock(id, pollId);

      if (!poll) {
        throw new NotFoundException();
      }

      if (!canManage(poll, member, role)) {
        throw new ForbiddenException();
      }

      // 投票锁覆盖创建和关联写入。即使安排已移入回收站，也不能重复生成。
      if (!poll.closed || poll.scheduledTaskId) {
        throw new ConflictException();
      }

      if (!winningDates(summary(poll, member, role)).includes(schedule.date)) {
        throw new BadRequestException();
      }

      const task = await tx.tasks.create(id, {
        ...schedule,
        title: poll.title,
        category: '出游',
      }, user, member);
      assert(task && !Array.isArray(task), '投票转安排应创建一条记事');
      poll.scheduledTaskId = task.taskId;
      return summary(await tx.polls.save(id, poll), member, role);
    });
  }

  change(user: UserId, family: string, pollId: string, change: PollChange) {
    return this.members.withMember(user, family, async (tx, id, member, role) => {
      const poll = await tx.polls.lock(id, pollId);

      if (!poll) {
        throw new NotFoundException();
      }

      if (poll.closed) {
        throw new ConflictException();
      }

      if (change.action === 'close') {
        if (!canManage(poll, member, role)) {
          throw new ForbiddenException();
        }

        poll.closed = true;
      } else {
        if (!poll.dates.includes(change.date)) {
          throw new BadRequestException();
        }

        poll.votes[member] = change.date;
      }

      return summary(await tx.polls.save(id, poll), member, role);
    });
  }
}
