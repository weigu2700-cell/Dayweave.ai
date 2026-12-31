import { z } from 'zod';
import { calendarDate } from '@dayweave/contracts/days';
import { taskAssignmentSchema, taskScheduleSchema } from '@dayweave/contracts/tasks';
import { validName } from '@dayweave/contracts/text';

export const createPollSchema = z.strictObject({
  pollId: z.uuid().toLowerCase(),
  title: validName.regex(/^[\s\S]{1,60}$/u),
  dates: z.array(calendarDate).min(2).max(6).refine((dates) => new Set(dates).size === dates.length),
});
export const pollChangeSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('vote'), date: calendarDate }),
  z.strictObject({ action: z.literal('close') }),
]);

export const pollScheduleSchema = z.strictObject({
  date: calendarDate,
  time: taskScheduleSchema.shape.time,
  assigneeId: taskAssignmentSchema.shape.assigneeId,
});

export type PollSchedule = z.infer<typeof pollScheduleSchema>;

export const familyPollSchema = createPollSchema.extend({
  counts: z.array(z.int().nonnegative()),
  choice: calendarDate.nullable(),
  closed: z.boolean(),
  canClose: z.boolean(),
  canSchedule: z.boolean(),
  scheduled: z.boolean(),
}).refine(({ dates, counts, choice }) =>
  counts.length === dates.length && (choice === null || dates.includes(choice)),
);

export type CreatePoll = z.infer<typeof createPollSchema>;
export type PollChange = z.infer<typeof pollChangeSchema>;
export type FamilyPoll = z.infer<typeof familyPollSchema>;

export function winningDates({ dates, counts, closed }: Pick<FamilyPoll, 'dates' | 'counts' | 'closed'>) {
  const highest = Math.max(...counts);

  if (!closed || highest <= 0) {
    return [];
  }

  return dates.filter((_, index) => counts[index] === highest);
}
