import type { UserId } from '@dayweave/contracts/identifiers';
import { goalId, goalProgress, newGoal, type GoalProgress, type NewGoal } from '@dayweave/contracts/personal-goals';
import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CurrentUserId } from '../auth/current-user-id.decorator.js';
import { SessionGuard } from '../auth/session.guard.js';
import { PersonalGoalsService } from './personal-goals.service.js';

@Controller('personal-goals')
@UseGuards(SessionGuard)
export class PersonalGoalsController {
  constructor(private readonly goals: PersonalGoalsService) {}

  @Get()
  list(@CurrentUserId() user: UserId) {
    return this.goals.list(user);
  }

  @Post()
  create(@CurrentUserId() user: UserId, @Body(new ZodValidationPipe(newGoal)) draft: NewGoal) {
    return this.goals.create(user, draft);
  }

  @Patch(':goalId')
  update(
    @CurrentUserId() user: UserId,
    @Param('goalId', new ZodValidationPipe(goalId)) id: string,
    @Body(new ZodValidationPipe(goalProgress)) change: GoalProgress,
  ) {
    return this.goals.update(user, id, change);
  }
}
