import type { UserId } from '@dayweave/contracts/identifiers';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../../auth/current-user-id.decorator.js';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { familyRevisionSchema } from '@dayweave/contracts';
import { parseRequest } from '../../../common/parse-request.js';
import { SessionsService } from '../../sessions/sessions.service.js';
import { FamilyChanges } from './family-changes.js';
import { SessionGuard, withBearer } from '../../auth/session.guard.js';
import { FamiliesService } from './families.service.js';

@Controller('families')
@UseGuards(SessionGuard)
export class FamiliesController {
  constructor(
    private readonly families: FamiliesService,
    private readonly sessions: SessionsService,
    private readonly changes: FamilyChanges,
  ) {}

  @Get(':familyId/changes')
  async watch(
    @CurrentUserId() userId: UserId,
    @Param('familyId') id: string,
    @Query('after') cursor: unknown,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const after = parseRequest(familyRevisionSchema.optional(), cursor);
    const family = await this.families.getFamily(userId, id);
    const { familyId } = family;

    if (after === this.changes.revision(familyId)) {
      await this.changes.wait(familyId, reply);
      // 等待期间会话可能已撤销，同账号离组再加入也不能延续原订阅。
      await withBearer(request, reply, (token) => this.sessions.restore(token));
      const current = await this.families.getFamily(userId, familyId);

      if (current.memberId !== family.memberId) {
        throw new NotFoundException();
      }
    }

    return { revision: this.changes.revision(familyId) };
  }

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
