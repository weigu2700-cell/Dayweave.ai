import { z } from 'zod';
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
