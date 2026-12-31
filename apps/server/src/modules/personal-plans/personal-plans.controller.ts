import type { UserId } from '@dayweave/contracts/identifiers';
import {
  changePersonalPlan,
  createPersonalPlan,
  personalPlanId,
  type ChangePersonalPlan,
  type NewPersonalPlan,
} from '@dayweave/contracts/personal-plans';
import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CurrentUserId } from '../auth/current-user-id.decorator.js';
import { SessionGuard } from '../auth/session.guard.js';
import { PersonalPlansService } from './personal-plans.service.js';

@Controller('personal-plans')
@UseGuards(SessionGuard)
export class PersonalPlansController {
  constructor(private readonly plans: PersonalPlansService) {}

  @Get()
  list(@CurrentUserId() userId: UserId) {
    return this.plans.list(userId);
  }

  @Get('trash')
  trash(@CurrentUserId() userId: UserId) {
    return this.plans.list(userId, true);
  }

  @Post()
  create(
    @CurrentUserId() userId: UserId,
    @Body(new ZodValidationPipe(createPersonalPlan)) draft: NewPersonalPlan,
  ) {
    return this.plans.create(userId, draft);
  }

  @Patch(':planId')
  change(
    @CurrentUserId() userId: UserId,
    @Param('planId', new ZodValidationPipe(personalPlanId)) id: string,
    @Body(new ZodValidationPipe(changePersonalPlan)) change: ChangePersonalPlan,
  ) {
    return this.plans.change(userId, id, change);
  }
}
