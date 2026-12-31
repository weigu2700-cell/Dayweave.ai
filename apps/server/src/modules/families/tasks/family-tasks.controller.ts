import {
  createTaskSchema,
  taskAssignmentSchema,
  taskTrashChangeSchema,
  taskChangeSchema,
  maxTaskSteps,
  taskStepChangeSchema,
} from '@dayweave/contracts';
import {
  BadRequestException,
  Controller,
  Get,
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
import { FamilyTasksService } from './family-tasks.service.js';

const stepIndex = z.string().regex(/^(0|[1-9][0-9]*)$/).transform(Number)
  .pipe(z.int().lt(maxTaskSteps));

@Controller('families/:familyId/tasks')
@UseGuards(SessionGuard)
export class FamilyTasksController {
  constructor(private readonly tasks: FamilyTasksService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    return this.tasks.list(req.session.userId, family);
  }

  @Get('trash')
  trash(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    return this.tasks.trash(req.session.userId, family);
  }

  @Patch(':taskId/trash')
  move(
    @Req() req: AuthenticatedRequest,
    @Param('familyId') family: string,
    @Param('taskId') taskId: string,
  ) {
    const change = taskTrashChangeSchema.safeParse(req.body);

    if (!change.success || !z.uuid().safeParse(taskId).success) {
      throw new BadRequestException();
    }

    return this.tasks.move(req.session.userId, family, taskId, change.data);
  }

  @Post()
  create(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    const draft = createTaskSchema.safeParse(req.body);

    if (!draft.success) {
      throw new BadRequestException();
    }

    return this.tasks.create(req.session.userId, family, draft.data);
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

    return this.tasks.setStep(
      req.session.userId,
      family,
      taskId,
      index.data,
      change.data.done,
    );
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

    return this.tasks.update(req.session.userId, family, taskId, change);
  }
}
