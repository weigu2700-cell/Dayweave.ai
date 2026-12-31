import { calendarDate } from '@dayweave/contracts/days';
import { shortText } from '@dayweave/contracts/text';
import { z } from 'zod';

export const goalId = z.uuid().toLowerCase();
export const newGoal = z.strictObject({
  goalId,
  title: shortText,
  deadline: calendarDate.nullable(),
  estimatedMinutes: z.int32().positive(),
});
export const goalProgress = z.strictObject({
  completedMinutes: z.int32().nonnegative(),
  version: z.int32().positive(),
});
export const personalGoal = newGoal.extend(goalProgress.shape);

export type NewGoal = z.infer<typeof newGoal>;
export type GoalProgress = z.infer<typeof goalProgress>;
export type PersonalGoal = z.infer<typeof personalGoal>;
