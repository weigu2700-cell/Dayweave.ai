import { createPollSchema, pollChangeSchema, pollScheduleSchema } from '@dayweave/contracts/polls';
import { BadRequestException, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { type AuthenticatedRequest, SessionGuard } from '../../auth/session.guard.js';
import { FamilyPollsService } from './family-polls.service.js';

@Controller('families/:familyId/polls')
@UseGuards(SessionGuard)
export class FamilyPollsController {
  constructor(private readonly polls: FamilyPollsService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    return this.polls.list(req.session.userId, family);
  }

  @Post()
  create(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    const draft = createPollSchema.safeParse(req.body);

    if (!draft.success) {
      throw new BadRequestException();
    }

    return this.polls.create(req.session.userId, family, draft.data);
  }

  @Post(':pollId/task')
  schedule(
    @Req() req: AuthenticatedRequest,
    @Param('familyId') family: string,
    @Param('pollId') pollId: string,
  ) {
    const schedule = pollScheduleSchema.safeParse(req.body);

    if (!schedule.success || !z.uuid().safeParse(pollId).success) {
      throw new BadRequestException();
    }

    return this.polls.schedule(req.session.userId, family, pollId, schedule.data);
  }

  @Patch(':pollId')
  change(
    @Req() req: AuthenticatedRequest,
    @Param('familyId') family: string,
    @Param('pollId') pollId: string,
  ) {
    const change = pollChangeSchema.safeParse(req.body);

    if (!change.success || !z.uuid().safeParse(pollId).success) {
      throw new BadRequestException();
    }

    return this.polls.change(req.session.userId, family, pollId, change.data);
  }
}
