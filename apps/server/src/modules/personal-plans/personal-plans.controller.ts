import {
  changePersonalPlan,
  createPersonalPlan,
  personalPlanId,
} from '@dayweave/contracts/personal-plans';
import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type AuthenticatedRequest,
  SessionGuard,
} from '../auth/session.guard.js';
import { PersonalPlansService } from './personal-plans.service.js';

@Controller('personal-plans')
@UseGuards(SessionGuard)
export class PersonalPlansController {
  constructor(private readonly plans: PersonalPlansService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.plans.list(req.session.userId);
  }

  @Get('trash')
  trash(@Req() req: AuthenticatedRequest) {
    return this.plans.list(req.session.userId, true);
  }

  @Post()
  create(@Req() req: AuthenticatedRequest) {
    const draft = createPersonalPlan.safeParse(req.body);

    if (!draft.success) {
      throw new BadRequestException();
    }

    return this.plans.create(req.session.userId, draft.data);
  }

  @Patch(':planId')
  change(@Req() req: AuthenticatedRequest, @Param('planId') planId: string) {
    const id = personalPlanId.safeParse(planId);
    const change = changePersonalPlan.safeParse(req.body);

    if (!id.success || !change.success) {
      throw new BadRequestException();
    }

    return this.plans.change(req.session.userId, id.data, change.data);
  }
}
