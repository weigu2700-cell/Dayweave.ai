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
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type AuthenticatedRequest,
  SessionGuard,
} from '../../auth/session.guard.js';
import { FamilyMembersService } from './family-members.service.js';

@Controller('families/:familyId/members')
@UseGuards(SessionGuard)
export class FamilyMembersController {
  constructor(private readonly members: FamilyMembersService) {}

  @Get()
  list(
    @Req() request: AuthenticatedRequest,
    @Param('familyId') familyId: string,
  ) {
    return this.members.listMembers(request.session.userId, familyId);
  }

  @Post()
  addUnlinked(
    @Req() request: AuthenticatedRequest,
    @Param('familyId') familyId: string,
    @Body() input: unknown,
  ) {
    return this.members.addUnlinkedMember(
      request.session.userId,
      familyId,
      input,
    );
  }

  @Patch(':memberId')
  updateDisplayName(
    @Req() request: AuthenticatedRequest,
    @Param('familyId') familyId: string,
    @Param('memberId') memberId: string,
    @Body() input: unknown,
  ) {
    return this.members.updateDisplayName(
      request.session.userId,
      familyId,
      memberId,
      input,
    );
  }

  @Delete(':memberId')
  @HttpCode(204)
  remove(
    @Req() request: AuthenticatedRequest,
    @Param('familyId') familyId: string,
    @Param('memberId') memberId: string,
  ) {
    if (request.body !== undefined) {
      throw new BadRequestException();
    }

    return this.members.removeMember(
      request.session.userId,
      familyId,
      memberId,
    );
  }

  @Post(':memberId/leave')
  @HttpCode(204)
  leave(
    @Req() request: AuthenticatedRequest,
    @Param('familyId') familyId: string,
    @Param('memberId') memberId: string,
  ) {
    if (request.body !== undefined) {
      throw new BadRequestException();
    }

    return this.members.leaveFamily(request.session.userId, familyId, memberId);
  }
}
