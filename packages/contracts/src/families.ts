import { z } from 'zod';
import {
  familyIdSchema,
  invitationIdSchema,
  memberIdSchema,
} from '@dayweave/contracts/identifiers';

// PostgreSQL text 不接受 NUL，孤立代理项在 UTF-8 编码时会被替换。
const validText = z
  .string()
  .refine((name) => !name.includes('\0') && !/[\uD800-\uDFFF]/u.test(name));

const validName = validText.trim();

// u 按 Unicode 码点计数，[\s\S] 包含换行并兼容 Web 的 ES2017 编译目标。
const shortText = validName.regex(/^[\s\S]{1,100}$/u);
const memberDisplayName = validName.regex(/^[\s\S]{1,50}$/u);

const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const createFamilyRequestSchema = z.strictObject({
  name: shortText,
  displayName: memberDisplayName,
});
export const addUnlinkedMemberRequestSchema = z.strictObject({
  displayName: memberDisplayName,
});
export const updateMemberDisplayNameRequestSchema =
  addUnlinkedMemberRequestSchema;
export const acceptFamilyInvitationRequestSchema =
  addUnlinkedMemberRequestSchema.extend({ token });

export const familyRoleSchema = z.enum(['owner', 'member']);
export const createFamilyResponseSchema = z.strictObject({
  familyId: familyIdSchema,
  memberId: memberIdSchema,
});
export const acceptFamilyInvitationResponseSchema = createFamilyResponseSchema;

// 查询保留历史名称，写入时才应用新长度上限和去空白规则。
export const familySummarySchema = createFamilyResponseSchema.extend({
  name: z.string().min(1),
  displayName: z.string().min(1),
  role: familyRoleSchema,
});
export const familyMemberSummarySchema = z.strictObject({
  memberId: memberIdSchema,
  displayName: z.string().min(1),
  role: familyRoleSchema,
  hasAccount: z.boolean(),
});

const timestamp = z.iso.datetime({ offset: true });
export const familyInvitationSummarySchema = z.strictObject({
  invitationId: invitationIdSchema,
  createdAt: timestamp,
  expiresAt: timestamp,
});
export const createFamilyInvitationResponseSchema =
  familyInvitationSummarySchema.extend({ token });

export type FamilyRole = z.infer<typeof familyRoleSchema>;
export type CreateFamilyRequest = z.infer<typeof createFamilyRequestSchema>;
export type CreateFamilyResponse = z.infer<typeof createFamilyResponseSchema>;
export type FamilySummary = z.infer<typeof familySummarySchema>;
export type AddUnlinkedMemberRequest = z.infer<
  typeof addUnlinkedMemberRequestSchema
>;
export type UpdateMemberDisplayNameRequest = z.infer<
  typeof updateMemberDisplayNameRequestSchema
>;
export type FamilyMemberSummary = z.infer<typeof familyMemberSummarySchema>;
export type FamilyInvitationSummary = z.infer<
  typeof familyInvitationSummarySchema
>;
export type CreateFamilyInvitationResponse = z.infer<
  typeof createFamilyInvitationResponseSchema
>;
export type AcceptFamilyInvitationRequest = z.infer<
  typeof acceptFamilyInvitationRequestSchema
>;
export type AcceptFamilyInvitationResponse = z.infer<
  typeof acceptFamilyInvitationResponseSchema
>;

const taskDate = z.iso.date().refine((day) => !day.startsWith('0000'));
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
const taskStepSchema = taskStepChangeSchema.extend({ title: shortText });
export type TaskStep = z.infer<typeof taskStepSchema>;
const taskTime = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/);
const schedule = { date: taskDate.nullable(), time: taskTime.nullable() };
export const taskAdjustmentRequestSchema = generateTaskDraftRequestSchema.extend({ kind: z.literal('adjust') });
export const taskAdjustmentSchema = z.strictObject(schedule);
export type TaskAdjustment = z.infer<typeof taskAdjustmentSchema>;
type Schedule = { date: string | null; time?: string | null | undefined };
const validSchedule = (input: Schedule) => input.time == null || input.date !== null;

export const taskScheduleSchema = z.strictObject(schedule).refine(validSchedule);
const taskVersion = z.int32().positive();
export const taskAssignmentSchema = z.strictObject({
  version: taskVersion,
  assigneeId: memberIdSchema.nullable(),
});
const taskFields = taskDraftSchema
  .extend({
    time: schedule.time.optional(),
    assigneeId: taskAssignmentSchema.shape.assigneeId.optional(),
  })
  .refine(validSchedule);
export type TaskSchedule = z.infer<typeof taskScheduleSchema>;

export const taskCompletionSchema = z.strictObject({ completed: z.boolean() });
export const taskEditSchema = taskDraftSchema.extend({
  version: taskVersion,
  time: schedule.time,
  assigneeId: taskAssignmentSchema.shape.assigneeId,
  stepTitles: z.array(shortText).max(maxTaskSteps),
}).refine(validSchedule);
export type TaskEdit = z.infer<typeof taskEditSchema>;
export const taskChangeSchema = z.union([
  taskEditSchema,
  taskCompletionSchema,
  taskScheduleSchema.safeExtend({ version: taskVersion }),
]);
export type TaskChange = z.infer<typeof taskChangeSchema>;
export const createTaskSchema = taskFields.safeExtend({
  steps: z.array(shortText).max(maxTaskSteps).optional(),
});
// 生成结果和正式记事分开校验，模型不能指定成员 ID 或完成状态。
export const generatedTaskDraftSchema = taskDraftSchema
  .extend({ time: schedule.time.optional(), steps: createTaskSchema.shape.steps })
  .refine(validSchedule);
export type GeneratedTaskDraft = z.infer<typeof generatedTaskDraftSchema>;

export const familyTaskSchema = taskFields.safeExtend({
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
    stepTitles: steps?.map((step) => step.title) ?? [],
  };
}

export const familyNoteUpdateSchema = z.strictObject({
  text: validText.regex(/^[\s\S]{0,500}$/u),
  version: z.int32().nonnegative(),
});
export const familyNoteSchema = familyNoteUpdateSchema.extend({
  editorMemberId: memberIdSchema.nullable(),
});
export type FamilyNoteUpdate = z.infer<typeof familyNoteUpdateSchema>;
export type FamilyNote = z.infer<typeof familyNoteSchema>;
