import type { UserId } from '@dayweave/contracts/identifiers';
import {
  createPollSchema,
  pollChangeSchema,
  pollScheduleSchema,
  type CreatePoll,
  type PollChange,
  type PollSchedule,
} from '@dayweave/contracts/polls';
import { Body, Controller, Get, Param, Patch, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { CurrentUserId } from '../../auth/current-user-id.decorator.js';
import { NotifyFamily } from '../core/family-changes.js';
import { SessionGuard } from '../../auth/session.guard.js';
import { FamilyPollsService } from './family-polls.service.js';

const pollIdPipe = new ZodValidationPipe(z.uuid());

@Controller('families/:familyId/polls')
@UseGuards(SessionGuard)
@UseInterceptors(NotifyFamily)
export class FamilyPollsController {
  constructor(private readonly polls: FamilyPollsService) {}

  @Get()
  list(@CurrentUserId() userId: UserId, @Param('familyId') family: string) {
    return this.polls.list(userId, family);
  }

  @Post()
  create(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Body(new ZodValidationPipe(createPollSchema)) draft: CreatePoll,
  ) {
    return this.polls.create(userId, family, draft);
  }

  @Post(':pollId/task')
  schedule(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Param('pollId', pollIdPipe) pollId: string,
    @Body(new ZodValidationPipe(pollScheduleSchema)) schedule: PollSchedule,
  ) {
    return this.polls.schedule(userId, family, pollId, schedule);
  }

  @Patch(':pollId')
  change(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Param('pollId', pollIdPipe) pollId: string,
    @Body(new ZodValidationPipe(pollChangeSchema)) change: PollChange,
  ) {
    return this.polls.change(userId, family, pollId, change);
  }
}
