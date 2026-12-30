import {
  createTaskSchema,
  taskAssignmentSchema,
  taskChangeSchema,
  maxTaskSteps,
  taskStepChangeSchema,
} from '@dayweave/contracts';
import {
  BadRequestException,
  ConflictException,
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
} from '../../auth/session.guard.js';
import type { TaskChange } from '../persistence/family-unit-of-work.js';
import { FamilyMembersService } from '../members/family-members.service.js';

const stepIndex = z.string().regex(/^(0|[1-9][0-9]*)$/).transform(Number)
  .pipe(z.int().lt(maxTaskSteps));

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

    return this.members.withTargetMember(
      req.session.userId,
      family,
      draft.data.assigneeId,
      (tx, id) => tx.tasks.create(id, draft.data),
    );
  }

  @Patch(':taskId/steps/:index')
  setStep(
    @Req() req: AuthenticatedRequest,
    @Param('familyId') family: string,
    @Param('taskId') taskId: string,
    @Param('index') rawIndex: string,
  ) {
    const index = stepIndex.safeParse(rawIndex);
    const change = taskStepChangeSchema.safeParse(req.body);

    if (!index.success || !change.success || !z.uuid().safeParse(taskId).success) {
      throw new BadRequestException();
    }

    return this.members.withMember(req.session.userId, family, async (tx, id) => {
      const task = await tx.tasks.setStep(id, taskId, index.data, change.data.done);

      if (!task) {
        throw new NotFoundException();
      }

      return task;
    });
  }

  @Patch(':taskId')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('familyId') family: string,
    @Param('taskId') taskId: string,
  ) {
    return this.applyChange(
      req,
      family,
      taskId,
      taskChangeSchema.safeParse(req.body).data,
    );
  }

  @Patch(':taskId/assignee')
  assign(
    @Req() req: AuthenticatedRequest,
    @Param('familyId') family: string,
    @Param('taskId') taskId: string,
  ) {
    return this.applyChange(
      req,
      family,
      taskId,
      taskAssignmentSchema.safeParse(req.body).data,
    );
  }

  private applyChange(
    req: AuthenticatedRequest,
    family: string,
    taskId: string,
    change: TaskChange | undefined,
  ) {
    if (!change || !z.uuid().safeParse(taskId).success) {
      throw new BadRequestException();
    }

    return this.members.withTargetMember(
      req.session.userId,
      family,
      'assigneeId' in change ? change.assigneeId : null,
      async (tx, id) => {
        const task = await tx.tasks.update(id, taskId, change);

        if (task === 'invalid-steps') {
          throw new BadRequestException();
        }

        if (task === 'conflict') {
          throw new ConflictException();
        }

        if (!task) {
          throw new NotFoundException();
        }

        return task;
      },
    );
  }
}
