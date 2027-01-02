import { z } from 'zod';
import { shiftDay } from '@dayweave/core/days';
import { calendarDate as taskDate } from '@dayweave/contracts/days';
import { memberIdSchema } from '@dayweave/contracts/identifiers';
import { shortText, validName } from '@dayweave/contracts/text';

export const generateTaskDraftRequestSchema = z.strictObject({
  text: validName.regex(/^[\s\S]{1,500}$/u),
  today: taskDate,
});

export const taskDraftSchema = z.strictObject({
  title: shortText,
  date: taskDate.nullable(),
  category: z.enum(['家务', '采购', '孩子', '出游', '其他']),
});
export const maxTaskSteps = 20;
export const taskStepChangeSchema = z.strictObject({ done: z.boolean() });
const taskStepSchema = taskStepChangeSchema.extend({ stepId: z.uuid(), title: shortText });
export type TaskStep = z.infer<typeof taskStepSchema>;
const taskTime = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/);
const schedule = { date: taskDate.nullable(), time: taskTime.nullable() };
export const taskAdjustmentRequestSchema = generateTaskDraftRequestSchema.extend({ kind: z.literal('adjust') });
export const taskAdjustmentSchema = z.strictObject(schedule);
export type TaskAdjustment = z.infer<typeof taskAdjustmentSchema>;
const endTime = taskTime.nullish();
type Interval = { time?: string | null | undefined; endTime?: string | null | undefined };

function validInterval(input: Interval) {
  return input.endTime == null || (input.time != null && input.time < input.endTime);
}

function validSchedule(input: Interval & { date: string | null }) {
  return (input.time == null || input.date !== null) && validInterval(input);
}

export const taskScheduleSchema = z.strictObject(schedule).refine(validSchedule);
const taskVersion = z.int32().positive();
export const taskHandoffSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('request'), version: taskVersion, recipientId: memberIdSchema }),
  z.strictObject({ action: z.enum(['accept', 'reject', 'withdraw']), version: taskVersion }),
]);
export type TaskHandoff = z.infer<typeof taskHandoffSchema>;

export const taskAssignmentSchema = z.strictObject({
  version: taskVersion,
  assigneeId: memberIdSchema.nullable(),
});
export type TaskAssignment = z.infer<typeof taskAssignmentSchema>;
const taskFields = taskDraftSchema
  .extend({
    time: schedule.time.optional(),
    endTime,
    assigneeId: taskAssignmentSchema.shape.assigneeId.optional(),
  })
  .refine(validSchedule);
export type TaskSchedule = z.infer<typeof taskScheduleSchema>;

export const taskCompletionSchema = z.strictObject({ completed: z.boolean() });
export const taskEditSchema = taskDraftSchema.extend({
  version: taskVersion,
  time: schedule.time,
  endTime,
  assigneeId: taskAssignmentSchema.shape.assigneeId,
  steps: z.array(z.strictObject({
    stepId: z.uuid().optional(),
    title: shortText,
  })).max(maxTaskSteps),
  removedSteps: z.array(taskStepChangeSchema.extend({ stepId: z.uuid() })).max(maxTaskSteps),
  restoreRemoved: z.literal(true).optional(),
}).refine(validSchedule);
export type TaskEdit = z.infer<typeof taskEditSchema>;
export const taskChangeSchema = z.union([
  taskEditSchema,
  taskCompletionSchema,
  taskScheduleSchema.safeExtend({ version: taskVersion, endTime }),
]);
export type TaskChange = z.infer<typeof taskChangeSchema>;
export const maxWeeklyCount = 12;
const weeklyCount = z.int().min(2).max(maxWeeklyCount);

const weeklyTimeEntry = z.strictObject({
  taskId: z.uuid().toLowerCase(),
  version: taskVersion,
  time: schedule.time,
  endTime,
}).refine(validInterval);

// 撤销时每次安排可能需要恢复不同的钟点。
export const weeklyTimeSchema = z.array(weeklyTimeEntry).min(1).max(maxWeeklyCount)
  .refine((changes) => new Set(changes.map(({ taskId }) => taskId)).size === changes.length);
export type WeeklyTimeChange = z.infer<typeof weeklyTimeSchema>;

export function weeklyDates(date: string | null, count: number): string[] {
  if (!date || !weeklyCount.safeParse(count).success || !taskDate.safeParse(date).success) {
    return [];
  }

  const dates = [date];

  for (let i = 1; i < count; i++) {
    const next = shiftDay(date, i * 7);

    if (!next) {
      return [];
    }

    dates.push(next);
  }

  return dates;
}

const rotationSchema = z.array(memberIdSchema).min(2).max(maxWeeklyCount)
  .refine((ids) => new Set(ids).size === ids.length);

export const createTaskSchema = taskFields.safeExtend({
  steps: z.array(shortText).max(maxTaskSteps).optional(),
  weeklyCount: weeklyCount.optional(),
  rotation: rotationSchema.optional(),
}).refine((draft) => !draft.weeklyCount || weeklyDates(draft.date, draft.weeklyCount).length > 0)
  .refine(({ rotation, assigneeId, weeklyCount }) =>
    !rotation || (assigneeId == null && weeklyCount !== undefined && rotation.length <= weeklyCount),
  );

// 预览和落库都按创建时的顺序分配，单次改期不改变其他周次。
export function taskAssigneeAt({ rotation, assigneeId }: CreateTask, index: number) {
  return rotation?.length ? rotation[index % rotation.length] : assigneeId;
}

export const createTaskRequestSchema = createTaskSchema.safeExtend({
  submissionId: z.uuid().toLowerCase().optional(),
}).refine((draft) => !draft.weeklyCount || !!draft.submissionId);
export type CreateTaskRequest = z.infer<typeof createTaskRequestSchema>;

// 同一草稿的显式空值和省略字段等价，子项顺序有意义。
export function taskDraftKey({ title, category, date, time, endTime, assigneeId, steps, weeklyCount, rotation }: CreateTask) {
  const fields = [title, category, date, time ?? null, assigneeId ?? null, steps ?? []];

  if (endTime) {
    fields.push(endTime);
  }

  if (rotation) {
    return JSON.stringify([...fields, weeklyCount, rotation]);
  }

  // 保留历史单次提交的摘要，避免升级后重试报冲突。
  return JSON.stringify(weeklyCount ? [...fields, weeklyCount] : fields);
}

// 生成结果和正式记事分开校验，模型不能指定成员 ID 或完成状态。
export const generatedTaskDraftSchema = taskDraftSchema
  .extend({ time: schedule.time.optional(), steps: createTaskSchema.shape.steps })
  .refine(validSchedule);
export type GeneratedTaskDraft = z.infer<typeof generatedTaskDraftSchema>;

const weeklyOccurrence = z.strictObject({
  seriesId: z.uuid(),
  index: z.int().positive(),
  count: weeklyCount,
}).refine((part) => part.index <= part.count);

export const familyTaskSchema = taskFields.safeExtend({
  handoffTo: memberIdSchema.optional(),
  weekly: weeklyOccurrence.nullish(),
  version: taskVersion,
  taskId: z.uuid(),
  steps: z.array(taskStepSchema).max(maxTaskSteps).optional(),
  ...taskCompletionSchema.shape,
});
export type TaskDraft = z.infer<typeof taskDraftSchema>;
export type CreateTask = z.infer<typeof createTaskSchema>;
export type FamilyTask = z.infer<typeof familyTaskSchema>;

export function editableTask(task: FamilyTask): TaskEdit {
  const { version, title, category, date, time, assigneeId, steps } = task;
  return {
    version, title, category, date, time: time ?? null, assigneeId: assigneeId ?? null,
    ...(task.endTime && { endTime: task.endTime }),
    steps: steps?.map(({ stepId, title }) => ({ stepId, title })) ?? [],
    removedSteps: [],
  };
}

export const taskTrashChangeSchema = z.strictObject({
  trashed: z.boolean(),
  version: taskVersion,
});
export type TaskTrashChange = z.infer<typeof taskTrashChangeSchema>;

export const trashedTaskSchema = z.strictObject({
  weekly: familyTaskSchema.shape.weekly,
  taskId: familyTaskSchema.shape.taskId,
  version: taskVersion,
  title: shortText,
  ...schedule,
  endTime,
  assigneeId: taskAssignmentSchema.shape.assigneeId,
  expiresAt: z.iso.datetime(),
}).refine(validSchedule);
export type TrashedTask = z.infer<typeof trashedTaskSchema>;
