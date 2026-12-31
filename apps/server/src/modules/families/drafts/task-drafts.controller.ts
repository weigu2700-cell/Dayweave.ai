import type { UserId } from '@dayweave/contracts/identifiers';
import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUserId } from '../../auth/current-user-id.decorator.js';
import { SessionGuard } from '../../auth/session.guard.js';
import { TaskDraftsService } from './task-drafts.service.js';

@Controller('families/:familyId/task-drafts')
@UseGuards(SessionGuard)
export class TaskDraftsController {
  constructor(private readonly drafts: TaskDraftsService) {}

  @Post()
  generate(
    @CurrentUserId() userId: UserId,
    @Param('familyId') familyId: string,
    @Body() input: unknown,
  ) {
    return this.drafts.generate(userId, familyId, input);
  }
}
