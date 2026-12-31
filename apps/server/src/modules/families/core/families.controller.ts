import type { UserId } from '@dayweave/contracts/identifiers';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../../auth/current-user-id.decorator.js';
import { SessionGuard } from '../../auth/session.guard.js';
import { FamiliesService } from './families.service.js';

@Controller('families')
@UseGuards(SessionGuard)
export class FamiliesController {
  constructor(private readonly families: FamiliesService) {}

  @Post()
  create(@CurrentUserId() userId: UserId, @Body() input: unknown) {
    return this.families.createFamily(userId, input);
  }

  @Get()
  list(@CurrentUserId() userId: UserId) {
    return this.families.listMyFamilies(userId);
  }

  @Get(':familyId')
  get(
    @CurrentUserId() userId: UserId,
    @Param('familyId') familyId: string,
  ) {
    return this.families.getFamily(userId, familyId);
  }
}
