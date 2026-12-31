import type { UserId } from '@dayweave/contracts/identifiers';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUserId } from '../../auth/current-user-id.decorator.js';
import { NotifyFamily } from '../core/family-changes.js';
import { SessionGuard } from '../../auth/session.guard.js';
import { FamilyInvitationsService } from './family-invitations.service.js';

@Controller('families/:familyId/invitations')
@UseGuards(SessionGuard)
export class FamilyInvitationsController {
  constructor(private readonly invitations: FamilyInvitationsService) {}

  @Post()
  create(
    @CurrentUserId() userId: UserId,
    @Param('familyId') familyId: string,
    @Body() body: unknown,
  ) {
    if (body !== undefined) {
      throw new BadRequestException();
    }

    return this.invitations.createInvitation(userId, familyId);
  }

  @Get()
  list(
    @CurrentUserId() userId: UserId,
    @Param('familyId') familyId: string,
  ) {
    return this.invitations.listActiveInvitations(userId, familyId);
  }

  @Delete(':invitationId')
  @HttpCode(204)
  revoke(
    @CurrentUserId() userId: UserId,
    @Param('familyId') familyId: string,
    @Param('invitationId') invitationId: string,
    @Body() body: unknown,
  ) {
    if (body !== undefined) {
      throw new BadRequestException();
    }

    return this.invitations.revokeInvitation(userId, familyId, invitationId);
  }
}

@Controller('family-invitations')
@UseGuards(SessionGuard)
@UseInterceptors(NotifyFamily)
export class AcceptInvitationController {
  constructor(private readonly invitations: FamilyInvitationsService) {}

  @Post('accept')
  accept(@CurrentUserId() userId: UserId, @Body() input: unknown) {
    return this.invitations.acceptInvitation(userId, input);
  }
}
