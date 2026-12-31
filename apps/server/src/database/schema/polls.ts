import type { FamilyId, MemberId } from '@dayweave/contracts/identifiers';
import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, jsonb, pgTable, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { familyMembers, familyTasks } from './families.js';

export const familyPolls = pgTable(
  'family_polls',
  {
    familyId: uuid('family_id').$type<FamilyId>().notNull(),
    pollId: uuid('poll_id').notNull(),
    creatorId: uuid('creator_id').$type<MemberId>().notNull(),
    scheduledTaskId: uuid('scheduled_task_id'),
    title: varchar({ length: 60 }).notNull(),
    // 直接保存自然日字符串，避免数据库驱动将日期数组转换为本地时间。
    dates: jsonb().$type<string[]>().notNull(),
    votes: jsonb().$type<Record<string, string>>().default({}).notNull(),
    closed: boolean().default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.familyId, t.pollId] }),
    foreignKey({
      name: 'family_poll_creator',
      columns: [t.familyId, t.creatorId],
      foreignColumns: [familyMembers.familyId, familyMembers.id],
    }),
    foreignKey({
      name: 'family_poll_task',
      columns: [t.familyId, t.scheduledTaskId],
      foreignColumns: [familyTasks.familyId, familyTasks.taskId],
    }),
    check('poll_task_closed', sql`${t.scheduledTaskId} IS NULL OR ${t.closed}`),
    check('poll_title_not_blank', sql`${t.title} ~ '[^[:space:]]'`),
    check('poll_dates', sql`jsonb_typeof(${t.dates}) = 'array' AND jsonb_array_length(${t.dates}) BETWEEN 2 AND 6`),
    check('poll_votes', sql`jsonb_typeof(${t.votes}) = 'object'`),
  ],
);
