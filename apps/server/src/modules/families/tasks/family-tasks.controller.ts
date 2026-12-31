import {
  type CreateTaskRequest,
  createTaskRequestSchema,
  type TaskAssignment,
  taskAssignmentSchema,
  type TaskChange,
  taskChangeSchema,
  type TaskHandoff,
  taskHandoffSchema,
  taskStepChangeSchema,
  type TaskTrashChange,
  taskTrashChangeSchema,
  type WeeklyTimeChange,
  weeklyTimeSchema,
} from '@dayweave/contracts';
import type { UserId } from '@dayweave/contracts/identifiers';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { CurrentUserId } from '../../auth/current-user-id.decorator.js';
import { NotifyFamily } from '../core/family-changes.js';
import { SessionGuard } from '../../auth/session.guard.js';
import { FamilyTasksService } from './family-tasks.service.js';

const uuid = new ZodValidationPipe(z.uuid());

@Controller('families/:familyId/tasks')
@UseGuards(SessionGuard)
@UseInterceptors(NotifyFamily)
export class FamilyTasksController {
  constructor(private readonly tasks: FamilyTasksService) {}

  @Get()
  list(@CurrentUserId() userId: UserId, @Param('familyId') family: string) {
    return this.tasks.list(userId, family);
  }

  @Get('trash')
  trash(@CurrentUserId() userId: UserId, @Param('familyId') family: string) {
    return this.tasks.trash(userId, family);
  }

  @Patch(':taskId/trash')
  move(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Param('taskId', uuid) taskId: string,
    @Body(new ZodValidationPipe(taskTrashChangeSchema)) change: TaskTrashChange,
  ) {
    return this.tasks.move(userId, family, taskId, change);
  }

  @Post()
  create(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Body(new ZodValidationPipe(createTaskRequestSchema)) draft: CreateTaskRequest,
  ) {
    return this.tasks.create(userId, family, draft);
  }

  @Patch(':taskId/steps/:stepId')
  setStep(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Param('taskId', uuid) taskId: string,
    @Param('stepId', uuid) stepId: string,
    @Body(new ZodValidationPipe(taskStepChangeSchema)) change: z.infer<typeof taskStepChangeSchema>,
  ) {
    return this.tasks.setStep(userId, family, taskId, stepId.toLowerCase(), change.done);
  }

  @Patch('weekly-time')
  setWeeklyTime(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Body(new ZodValidationPipe(weeklyTimeSchema)) changes: WeeklyTimeChange,
  ) {
    return this.tasks.setWeeklyTime(userId, family, changes);
  }

  @Patch(':taskId')
  update(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Param('taskId', uuid) taskId: string,
    @Body(new ZodValidationPipe(taskChangeSchema)) change: TaskChange,
  ) {
    return this.tasks.update(userId, family, taskId, change);
  }

  @Patch(':taskId/handoff')
  handoff(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Param('taskId', uuid) taskId: string,
    @Body(new ZodValidationPipe(taskHandoffSchema)) change: TaskHandoff,
  ) {
    return this.tasks.handoff(userId, family, taskId, change);
  }

  @Patch(':taskId/assignee')
  assign(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Param('taskId', uuid) taskId: string,
    @Body(new ZodValidationPipe(taskAssignmentSchema)) change: TaskAssignment,
  ) {
    return this.tasks.update(userId, family, taskId, change);
  }
}
