import { isDeepStrictEqual } from 'node:util';
import type { FamilyRole } from '@dayweave/contracts';
import type { MemberId, UserId } from '@dayweave/contracts/identifiers';
import type { CreatePoll, FamilyPoll, PollChange } from '@dayweave/contracts/polls';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { FamilyMembersService } from '../members/family-members.service.js';
import type { StoredPoll } from '../persistence/family-unit-of-work.js';

function canClose(poll: StoredPoll, member: MemberId, role: FamilyRole) {
  return !poll.closed && (poll.creatorId === member || role === 'owner');
}

function summary(poll: StoredPoll, member: MemberId, role: FamilyRole): FamilyPoll {
  // 只返回汇总和本人的选择，禁止下发成员投票明细。
  const { pollId, title, dates, closed, votes } = poll;
  const choices = Object.values(votes);
  return {
    pollId, title, dates, closed,
    counts: dates.map((date) => choices.filter((choice) => choice === date).length),
    choice: votes[member] ?? null,
    canClose: canClose(poll, member, role),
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
        if (!canClose(poll, member, role)) {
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
