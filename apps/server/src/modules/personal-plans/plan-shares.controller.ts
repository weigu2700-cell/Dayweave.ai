import type { UserId } from '@dayweave/contracts/identifiers';
import { shareChange, type ShareChange } from '@dayweave/contracts/personal-plans';
import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CurrentUserId } from '../auth/current-user-id.decorator.js';
import { SessionGuard } from '../auth/session.guard.js';
import { PersonalPlansService } from './personal-plans.service.js';
import { PlanSharesQuery } from './plan-shares.query.js';

@Controller('plan-shares')
@UseGuards(SessionGuard)
export class PlanSharesController {
  constructor(
    private readonly query: PlanSharesQuery,
    private readonly plans: PersonalPlansService,
  ) {}

  @Get()
  list(@CurrentUserId() userId: UserId) {
    return this.query.list(userId);
  }

  @Patch()
  change(
    @CurrentUserId() userId: UserId,
    @Body(new ZodValidationPipe(shareChange)) input: ShareChange,
  ) {
    return this.plans.share(userId, input);
  }
}
