import { shareChange } from '@dayweave/contracts/personal-plans';
import { BadRequestException, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { type AuthenticatedRequest, SessionGuard } from '../auth/session.guard.js';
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
  list(@Req() req: AuthenticatedRequest) {
    return this.query.list(req.session.userId);
  }

  @Patch()
  change(@Req() req: AuthenticatedRequest) {
    const input = shareChange.safeParse(req.body);

    if (!input.success) {
      throw new BadRequestException();
    }

    return this.plans.share(req.session.userId, input.data);
  }
}
