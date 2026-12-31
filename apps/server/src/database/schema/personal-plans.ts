import type { FamilyId, MemberId, UserId } from '@dayweave/contracts/identifiers';
import type { NewPersonalPlan, PlanScope } from '@dayweave/contracts/personal-plans';
import { sql } from 'drizzle-orm';
import { boolean, check, date, foreignKey, index, integer, jsonb, pgTable, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { familyMembers, users } from './families.js';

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

// 授权绑定双方本次入户的成员标识，重新加入家庭时不继承旧授权。
export const planShares = pgTable('plan_shares', {
  userId: uuid('user_id').$type<UserId>().notNull(),
  planId: uuid('plan_id').notNull(),
  familyId: uuid('family_id').$type<FamilyId>().notNull(),
  senderId: uuid('sender_id').$type<MemberId>().notNull(),
  recipientId: uuid('recipient_id').$type<MemberId>().notNull(),
  scope: jsonb().$type<PlanScope>().notNull(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.planId, t.senderId, t.recipientId] }),
  foreignKey({
    name: 'share_plan',
    columns: [t.userId, t.planId],
    foreignColumns: [personalPlans.userId, personalPlans.planId],
  }),
  foreignKey({
    name: 'share_sender',
    columns: [t.familyId, t.senderId],
    foreignColumns: [familyMembers.familyId, familyMembers.id],
  }),
  foreignKey({
    name: 'share_recipient',
    columns: [t.familyId, t.recipientId],
    foreignColumns: [familyMembers.familyId, familyMembers.id],
  }),
  index('share_inbox').on(t.recipientId),
  check('share_distinct_members', sql`${t.senderId} <> ${t.recipientId}`),
  check('share_scope', sql`${t.scope} = '{"mode":"busy"}'::jsonb OR (
    ${t.scope} @> '{"mode":"details"}'::jsonb
    AND ${t.scope} - ARRAY['title','schedule','completed'] = '{"mode":"details"}'::jsonb
    AND jsonb_typeof(${t.scope}->'title') IS NOT DISTINCT FROM 'boolean'
    AND jsonb_typeof(${t.scope}->'schedule') IS NOT DISTINCT FROM 'boolean'
    AND jsonb_typeof(${t.scope}->'completed') IS NOT DISTINCT FROM 'boolean'
    AND NOT ${t.scope} @> '{"title":false,"schedule":false,"completed":false}'::jsonb
  )`),
]);
