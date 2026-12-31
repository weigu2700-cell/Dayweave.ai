import type { UserId } from '@dayweave/contracts/identifiers';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUserId } from '../../auth/current-user-id.decorator.js';
import { NotifyFamily } from '../core/family-changes.js';
import { SessionGuard } from '../../auth/session.guard.js';
import { FamilyMembersService } from './family-members.service.js';

@Controller('families/:familyId/members')
@UseGuards(SessionGuard)
@UseInterceptors(NotifyFamily)
export class FamilyMembersController {
  constructor(private readonly members: FamilyMembersService) {}

  @Get()
  list(
    @CurrentUserId() userId: UserId,
    @Param('familyId') familyId: string,
  ) {
    return this.members.listMembers(userId, familyId);
  }

  @Post()
  addUnlinked(
    @CurrentUserId() userId: UserId,
    @Param('familyId') familyId: string,
    @Body() input: unknown,
  ) {
    return this.members.addUnlinkedMember(userId, familyId, input);
  }

  @Patch(':memberId')
  updateDisplayName(
    @CurrentUserId() userId: UserId,
    @Param('familyId') familyId: string,
    @Param('memberId') memberId: string,
    @Body() input: unknown,
  ) {
    return this.members.updateDisplayName(userId, familyId, memberId, input);
  }

  @Delete(':memberId')
  @HttpCode(204)
  remove(
    @CurrentUserId() userId: UserId,
    @Param('familyId') familyId: string,
    @Param('memberId') memberId: string,
    @Body() body: unknown,
  ) {
    if (body !== undefined) {
      throw new BadRequestException();
    }

    return this.members.removeMember(userId, familyId, memberId);
  }

  @Post(':memberId/leave')
  @HttpCode(204)
  leave(
    @CurrentUserId() userId: UserId,
    @Param('familyId') familyId: string,
    @Param('memberId') memberId: string,
    @Body() body: unknown,
  ) {
    if (body !== undefined) {
      throw new BadRequestException();
    }

    return this.members.leaveFamily(userId, familyId, memberId);
  }
}
