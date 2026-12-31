import type { UserId } from '@dayweave/contracts/identifiers';
import { sql } from 'drizzle-orm';
import { check, date, integer, pgTable, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from './families.js';

export const personalGoals = pgTable('personal_goals', {
  userId: uuid('user_id').$type<UserId>().notNull().references(() => users.id),
  goalId: uuid('goal_id').notNull(),
  title: varchar({ length: 100 }).notNull(),
  deadline: date(),
  estimatedMinutes: integer('estimated_minutes').notNull(),
  completedMinutes: integer('completed_minutes').notNull().default(0),
  version: integer().notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.goalId] }),
  check('goal_title', sql`btrim(${t.title}) <> ''`),
  check('goal_minutes', sql`${t.estimatedMinutes} > 0 AND ${t.completedMinutes} >= 0`),
  check('goal_version', sql`${t.version} > 0`),
]);
