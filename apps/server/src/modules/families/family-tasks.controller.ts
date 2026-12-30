import { createTaskSchema, taskChangeSchema } from '@dayweave/contracts';
import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import {
  type AuthenticatedRequest,
  SessionGuard,
} from '../auth/session.guard.js';
import { FamilyMembersService } from './family-members.service.js';

@Controller('families/:familyId/tasks')
@UseGuards(SessionGuard)
export class FamilyTasksController {
  constructor(private readonly members: FamilyMembersService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    return this.members.withMember(req.session.userId, family, (tx, id) =>
      tx.tasks.list(id),
    );
  }

  @Post()
  create(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    const draft = createTaskSchema.safeParse(req.body);

    if (!draft.success) {
      throw new BadRequestException();
    }

    return this.members.withMember(req.session.userId, family, (tx, id) =>
      tx.tasks.create(id, draft.data),
    );
  }

  @Patch(':taskId')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('familyId') family: string,
    @Param('taskId') taskId: string,
  ) {
    const change = taskChangeSchema.safeParse(req.body);

    if (!change.success || !z.uuid().safeParse(taskId).success) {
      throw new BadRequestException();
    }

    return this.members.withMember(
      req.session.userId,
      family,
      async (tx, id) => {
        const task = await tx.tasks.update(id, taskId, change.data);

        if (!task) {
          throw new NotFoundException();
        }

        return task;
      },
    );
  }
}
