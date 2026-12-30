import { Controller, Param, Post, Req, UseGuards } from '@nestjs/common';
import {
  type AuthenticatedRequest,
  SessionGuard,
} from '../../auth/session.guard.js';
import { TaskDraftsService } from './task-drafts.service.js';

@Controller('families/:familyId/task-drafts')
@UseGuards(SessionGuard)
export class TaskDraftsController {
  constructor(private readonly drafts: TaskDraftsService) {}

  @Post()
  generate(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    return this.drafts.generate(req.session.userId, family, req.body);
  }
}
