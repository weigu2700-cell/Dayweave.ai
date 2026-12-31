import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type AuthenticatedRequest,
  SessionGuard,
} from '../../auth/session.guard.js';
import { FamilyInvitationsService } from './family-invitations.service.js';

@Controller('families/:familyId/invitations')
@UseGuards(SessionGuard)
export class FamilyInvitationsController {
  constructor(private readonly invitations: FamilyInvitationsService) {}

  @Post()
  create(
    @Req() request: AuthenticatedRequest,
    @Param('familyId') familyId: string,
  ) {
    if (request.body !== undefined) {
      throw new BadRequestException();
    }

    return this.invitations.createInvitation(request.session.userId, familyId);
  }

  @Get()
  list(
    @Req() request: AuthenticatedRequest,
    @Param('familyId') familyId: string,
  ) {
    return this.invitations.listActiveInvitations(
      request.session.userId,
      familyId,
    );
  }

  @Delete(':invitationId')
  @HttpCode(204)
  revoke(
    @Req() request: AuthenticatedRequest,
    @Param('familyId') familyId: string,
    @Param('invitationId') invitationId: string,
  ) {
    if (request.body !== undefined) {
      throw new BadRequestException();
    }

    return this.invitations.revokeInvitation(
      request.session.userId,
      familyId,
      invitationId,
    );
  }
}

@Controller('family-invitations')
@UseGuards(SessionGuard)
export class AcceptInvitationController {
  constructor(private readonly invitations: FamilyInvitationsService) {}

  @Post('accept')
  accept(@Req() request: AuthenticatedRequest, @Body() input: unknown) {
    return this.invitations.acceptInvitation(request.session.userId, input);
  }
}
