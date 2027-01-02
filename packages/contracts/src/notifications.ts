import { z } from 'zod';
import { taskAssignmentSchema, taskScheduleSchema } from '@dayweave/contracts/tasks';

const timestamp = z.iso.datetime({ offset: true });

export const inboxMessageSchema = z.strictObject({
  id: z.uuid(),
  taskId: z.uuid(),
  actorName: z.string().min(1),
  title: z.string().min(1),
  createdAt: timestamp,
  date: taskScheduleSchema.shape.date,
  time: taskScheduleSchema.shape.time,
  responsible: z.boolean().optional(),
  endTime: taskScheduleSchema.shape.time.optional(),
  readAt: timestamp.nullable(),
  kind: z.enum(['request', 'accepted', 'rejected', 'assigned', 'unassigned', 'rescheduled']),
  status: z.enum(['pending', 'accepted', 'rejected', 'withdrawn', 'invalid', 'assigned', 'unassigned', 'rescheduled']),
  requestVersion: taskAssignmentSchema.shape.version,
  taskVersion: taskAssignmentSchema.shape.version,
});

export const notificationPageSchema = z.strictObject({
  items: z.array(inboxMessageSchema),
  unreadCount: z.int().nonnegative(),
  nextCursor: z.string().nullable(),
});

export const notificationReadSchema = z.strictObject({
  id: z.uuid(),
  readAt: timestamp,
});

export type InboxMessage = z.infer<typeof inboxMessageSchema>;
export type NotificationPage = z.infer<typeof notificationPageSchema>;
