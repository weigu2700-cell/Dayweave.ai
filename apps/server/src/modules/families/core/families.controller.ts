import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type AuthenticatedRequest,
  SessionGuard,
} from '../../auth/session.guard.js';
import { FamiliesService } from './families.service.js';

@Controller('families')
@UseGuards(SessionGuard)
export class FamiliesController {
  constructor(private readonly families: FamiliesService) {}

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() input: unknown) {
    return this.families.createFamily(request.session.userId, input);
  }

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.families.listMyFamilies(request.session.userId);
  }

  @Get(':familyId')
  get(
    @Req() request: AuthenticatedRequest,
    @Param('familyId') familyId: string,
  ) {
    return this.families.getFamily(request.session.userId, familyId);
  }
}
