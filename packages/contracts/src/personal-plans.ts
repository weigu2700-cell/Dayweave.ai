import { z } from 'zod';
import { taskScheduleSchema } from '@dayweave/contracts/tasks';
import { shortText } from '@dayweave/contracts/text';

export const personalPlanId = z.uuid().toLowerCase();
export const createPersonalPlan = taskScheduleSchema.safeExtend({
  planId: personalPlanId,
  title: shortText,
});
export const changePersonalPlan = z.strictObject({ completed: z.boolean() });
export const personalPlan = createPersonalPlan.safeExtend(changePersonalPlan.shape);

export type NewPersonalPlan = z.infer<typeof createPersonalPlan>;
export type PersonalPlan = z.infer<typeof personalPlan>;
