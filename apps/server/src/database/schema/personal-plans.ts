import type { UserId } from '@dayweave/contracts/identifiers';
import type { NewPersonalPlan } from '@dayweave/contracts/personal-plans';
import { sql } from 'drizzle-orm';
import { boolean, check, date, integer, jsonb, pgTable, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './families.js';

export const personalPlans = pgTable('personal_plans', {
  userId: uuid('user_id').$type<UserId>().notNull().references(() => users.id),
  planId: uuid('plan_id').notNull(),
  title: varchar({ length: 100 }).notNull(),
  date: date(),
  time: varchar({ length: 5 }),
  completed: boolean().default(false).notNull(),
  original: jsonb().$type<NewPersonalPlan>().notNull(),
  version: integer().default(1).notNull(),
  trashedAt: timestamp('trashed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.planId] }),
  check('personal_version', sql`${t.version} > 0`),
  check('personal_title', sql`btrim(${t.title}) <> ''`),
  check('personal_time', sql`${t.time} IS NULL OR
    (${t.date} IS NOT NULL AND ${t.time} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`),
]);
