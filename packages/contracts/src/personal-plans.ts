import { z } from 'zod';
import { familyIdSchema, memberIdSchema } from '@dayweave/contracts/identifiers';
import { taskScheduleSchema } from '@dayweave/contracts/tasks';
import { shortText } from '@dayweave/contracts/text';

export const personalPlanId = z.uuid().toLowerCase();
export const createPersonalPlan = taskScheduleSchema.safeExtend({
  planId: personalPlanId,
  title: shortText,
});
const version = z.int32().positive();
export const changePersonalPlan = z.union([
  z.strictObject({ version, completed: z.boolean() }),
  z.strictObject({ version, trashed: z.boolean() }),
  taskScheduleSchema.safeExtend({ version, title: shortText }),
]);
export const personalPlan = createPersonalPlan.safeExtend({
  version,
  completed: z.boolean(),
  trashedAt: z.iso.datetime().nullable(),
});

export const trashedPlan = personalPlan.safeExtend({
  trashedAt: z.iso.datetime(),
  remainingMs: z.number().positive(),
});

export type ChangePersonalPlan = z.infer<typeof changePersonalPlan>;

export type NewPersonalPlan = z.infer<typeof createPersonalPlan>;
export type PersonalPlan = z.infer<typeof personalPlan>;

const scope = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('busy') }),
  z.strictObject({
    mode: z.literal('details'),
    title: z.boolean(),
    schedule: z.boolean(),
    completed: z.boolean(),
  }).refine((s) => s.title || s.schedule || s.completed),
]);
export const shareChange = z.strictObject({
  planId: personalPlanId,
  version,
  senderId: memberIdSchema,
  recipientId: memberIdSchema,
  scope: scope.nullable(),
});

const source = { familyName: z.string(), senderName: z.string() };
const schedule = taskScheduleSchema.shape;

const sharedView = z.discriminatedUnion('mode', [
  z.strictObject({
    ...source, mode: z.literal('busy'),
    date: schedule.date.unwrap(), time: schedule.time.unwrap(),
  }),
  z.strictObject({
    ...source, mode: z.literal('details'),
    title: shortText.optional(), completed: z.boolean().optional(),
    date: schedule.date.optional(), time: schedule.time.optional(),
  }).refine(({ title, completed, date, time }) => {
    if (date === undefined && time === undefined) {
      return title !== undefined || completed !== undefined;
    }

    return taskScheduleSchema.safeParse({ date, time }).success;
  }),
]);

export const planSharing = z.strictObject({
  people: z.array(z.strictObject({
    ...source,
    familyId: familyIdSchema,
    senderId: memberIdSchema,
    recipientId: memberIdSchema,
    recipientName: z.string(),
  })),
  plans: z.array(personalPlan.safeExtend({
    grants: z.array(z.strictObject({ recipientId: memberIdSchema, scope })),
  })),
  received: sharedView.array(),
});

export type PlanScope = z.infer<typeof scope>;
export type ShareChange = z.infer<typeof shareChange>;
export type PlanSharing = z.infer<typeof planSharing>;
export type SharedView = z.infer<typeof sharedView>;

// 服务端和发送前预览共用字段白名单，绝不展开原件或身份对象。
export function projectPlan(
  { familyName, senderName }: Pick<SharedView, 'familyName' | 'senderName'>,
  { title, date, time, completed }: Pick<PersonalPlan, 'title' | 'date' | 'time' | 'completed'>,
  access: PlanScope,
): SharedView | null {
  const mode = access.mode;

  if (mode === 'busy') {
    return date && time ? { familyName, senderName, mode, date, time } : null;
  }

  return {
    familyName, senderName, mode,
    ...(access.title && { title }),
    ...(access.schedule && { date, time }),
    ...(access.completed && { completed }),
  };
}
