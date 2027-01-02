import type { FamilyTask, TaskDraft, TaskStep } from '@dayweave/contracts';
import type {
  FamilyId,
  InvitationId,
  MemberId,
  UserId,
} from '@dayweave/contracts/identifiers';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

const recordedAt = (name: string) =>
  timestamp(name, { withTimezone: true }).defaultNow().notNull();

const timestamps = {
  createdAt: recordedAt('created_at'),
  updatedAt: recordedAt('updated_at'),
};

export const users = pgTable(
  'users',
  {
    id: uuid().$type<UserId>().defaultRandom().primaryKey(),
    email: varchar({ length: 254 }).unique(),
    nickname: varchar({ length: 50 }),
    avatarUrl: text('avatar_url'),
    avatarColor: text('avatar_color').notNull().default('indigo'),
    theme: text().notNull().default('system'),
    accent: text().notNull().default('indigo'),
    language: text(),
    calendarView: text('calendar_view').notNull().default('week'),
    reduceMotion: boolean('reduce_motion').notNull().default(false),
    profileVersion: integer('profile_version').notNull().default(1),
    status: text({ enum: ['active', 'disabled'] })
      .default('active')
      .notNull(),
    ...timestamps,
  },
  (t) => [
    check('valid_profile_colors', sql`${t.avatarColor} IN ('indigo','teal','rose','amber') AND ${t.accent} IN ('indigo','teal','rose','amber')`),
    check('valid_profile_theme', sql`${t.theme} IN ('system','light','dark')`),
    check('valid_profile_language', sql`${t.language} IN ('auto','zh','en')`),
    check('valid_calendar_view', sql`${t.calendarView} IN ('week','members')`),
    check('positive_profile_version', sql`${t.profileVersion} > 0`),
    check('valid_user_status', sql`${t.status} IN ('active', 'disabled')`),
  ],
);

export const families = pgTable(
  'families',
  {
    id: uuid().$type<FamilyId>().defaultRandom().primaryKey(),
    name: text().notNull(),
    ...timestamps,
  },
  (t) => [check('family_name_not_blank', sql`${t.name} ~ '[^[:space:]]'`)],
);

export const familyMembers = pgTable(
  'family_members',
  {
    id: uuid().$type<MemberId>().defaultRandom().primaryKey(),
    familyId: uuid('family_id')
      .$type<FamilyId>()
      .notNull()
      .references(() => families.id),
    userId: uuid('user_id')
      .$type<UserId>()
      .references(() => users.id),
    displayName: text('display_name').notNull(),
    role: text({ enum: ['owner', 'member'] }).notNull(),
    joinedAt: recordedAt('joined_at'),
    removedAt: timestamp('removed_at', { withTimezone: true }),
  },
  (t) => [
    check('member_name_not_blank', sql`${t.displayName} ~ '[^[:space:]]'`),
    check(
      'valid_member_role',
      sql`${t.role} = 'member' OR (${t.role} = 'owner' AND ${t.userId} IS NOT NULL)`,
    ),
    check(
      'owner_not_removed',
      sql`${t.role} <> 'owner' OR ${t.removedAt} IS NULL`,
    ),
    unique('family_member_identity').on(t.familyId, t.id),
    uniqueIndex('family_user_unique')
      .on(t.familyId, t.userId)
      .where(sql`${t.removedAt} IS NULL`),
    uniqueIndex('family_one_owner')
      .on(t.familyId)
      .where(sql`${t.role} = 'owner'`),
  ],
);

export const familyInvitations = pgTable(
  'family_invitations',
  {
    id: uuid().$type<InvitationId>().defaultRandom().primaryKey(),
    familyId: uuid('family_id')
      .$type<FamilyId>()
      .notNull()
      .references(() => families.id),
    createdByMemberId: uuid('created_by_member_id')
      .$type<MemberId>()
      .notNull()
      .references(() => familyMembers.id),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .default(sql`statement_timestamp()`),
    expiresAt: timestamp('expires_at', { withTimezone: true })
      .notNull()
      .default(sql`statement_timestamp() + interval '24 hours'`),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    acceptedByMemberId: uuid('accepted_by_member_id')
      .$type<MemberId>()
      .references(() => familyMembers.id),
  },
  (t) => [
    check(
      'invitation_acceptance',
      sql`(${t.acceptedAt} IS NULL) = (${t.acceptedByMemberId} IS NULL)`,
    ),
    check(
      'invitation_terminal_state',
      sql`${t.revokedAt} IS NULL OR ${t.acceptedAt} IS NULL`,
    ),
    index('pending_family_invitations')
      .on(t.familyId, t.expiresAt)
      .where(sql`${t.revokedAt} IS NULL AND ${t.acceptedAt} IS NULL`),
  ],
);

export const familyTasks = pgTable(
  'family_tasks',
  {
    taskId: uuid('id').defaultRandom().primaryKey(),
    submissionKey: text('submission_key').unique(),
    draftDigest: text('draft_digest'),
    weekly: jsonb().$type<NonNullable<FamilyTask['weekly']>>(),
    familyId: uuid('family_id')
      .$type<FamilyId>()
      .notNull()
      .references(() => families.id),
    title: varchar({ length: 100 }).notNull(),
    date: date('scheduled_on'),
    time: varchar('scheduled_time', { length: 5 }),
    endTime: varchar('scheduled_end_time', { length: 5 }),
    assigneeId: uuid('assignee_id').$type<MemberId>(),
    handoffTo: uuid('handoff_to').$type<MemberId>(),
    category: text().$type<TaskDraft['category']>().notNull(),
    steps: jsonb().$type<TaskStep[]>().notNull().default([]),
    removedSteps: jsonb('removed_steps').$type<TaskStep[]>().notNull().default([]),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    trashMembers: uuid('trash_members').array(),
    completed: boolean().default(false).notNull(),
    version: integer().notNull().default(1),
    createdAt: recordedAt('created_at'),
  },
  (t) => [
    foreignKey({
      name: 'family_task_assignee',
      columns: [t.familyId, t.assigneeId],
      foreignColumns: [familyMembers.familyId, familyMembers.id],
    }),
    foreignKey({
      name: 'family_task_handoff',
      columns: [t.familyId, t.handoffTo],
      foreignColumns: [familyMembers.familyId, familyMembers.id],
    }),
    check(
      'task_handoff_state',
      sql`${t.handoffTo} IS NULL OR (${t.assigneeId} IS NOT NULL AND ${t.assigneeId} <> ${t.handoffTo} AND NOT ${t.completed} AND ${t.deletedAt} IS NULL)`,
    ),
    unique('family_task_identity').on(t.familyId, t.taskId),
    index('family_task_order').on(t.familyId, t.createdAt, t.taskId),
    check(
      'task_time_requires_date',
      sql`${t.time} IS NULL OR (${t.date} IS NOT NULL AND ${t.time} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`,
    ),
    check(
      'task_end_after_start',
      sql`${t.endTime} IS NULL OR (${t.time} IS NOT NULL AND
        ${t.endTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND ${t.endTime} > ${t.time})`,
    ),
    check(
      'task_step_count',
      sql`jsonb_typeof(${t.steps}) = 'array' AND jsonb_array_length(${t.steps}) <= 20`,
    ),
    check(
      'task_trash_state',
      sql`(${t.deletedAt} IS NULL) = (${t.trashMembers} IS NULL)`,
    ),
    check('task_version', sql`${t.version} > 0`),
    check('task_title_not_blank', sql`${t.title} ~ '[^[:space:]]'`),
    check(
      'task_category',
      sql`${t.category} IN ('家务','采购','孩子','出游','其他')`,
    ),
  ],
);

export const familyNotes = pgTable(
  'family_notes',
  {
    familyId: uuid('family_id')
      .$type<FamilyId>()
      .primaryKey()
      .references(() => families.id),
    text: varchar({ length: 500 }).notNull(),
    version: integer().notNull(),
    editorMemberId: uuid('editor_member_id').$type<MemberId>().notNull(),
  },
  (t) => [
    foreignKey({
      name: 'family_note_editor',
      columns: [t.familyId, t.editorMemberId],
      foreignColumns: [familyMembers.familyId, familyMembers.id],
    }),
    check('family_note_version', sql`${t.version} > 0`),
  ],
);

export const familyNotifications = pgTable(
  'family_notifications',
  {
    id: uuid().defaultRandom().primaryKey(),
    familyId: uuid('family_id').$type<FamilyId>().notNull(),
    taskId: uuid('task_id').notNull(),
    recipientId: uuid('recipient_id').$type<MemberId>().notNull(),
    actorId: uuid('actor_id').$type<MemberId>().notNull(),
    requestVersion: integer('request_version').notNull(),
    kind: text({ enum: ['request', 'accepted', 'rejected', 'assigned', 'unassigned', 'rescheduled'] }).notNull(),
    status: text({ enum: ['pending', 'accepted', 'rejected', 'withdrawn', 'invalid', 'assigned', 'unassigned', 'rescheduled'] }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, precision: 3 }).default(sql`statement_timestamp()`).notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (t) => [
    foreignKey({
      name: 'notification_task',
      columns: [t.familyId, t.taskId],
      foreignColumns: [familyTasks.familyId, familyTasks.taskId],
    }).onDelete('cascade'),
    ...[t.actorId, t.recipientId].map((member) => foreignKey({
      name: 'notification_' + member.name,
      columns: [t.familyId, member],
      foreignColumns: [familyMembers.familyId, familyMembers.id],
    })),
    check('notification_identity', sql`${t.actorId} <> ${t.recipientId} AND ${t.requestVersion} > 0`),
    check('notification_state', sql`(${t.status} = 'pending') = (${t.closedAt} IS NULL) AND (
      (${t.kind} = 'request' AND ${t.status} IN ('pending','accepted','rejected','withdrawn','invalid')) OR
      (${t.kind} IN ('accepted','rejected','assigned','unassigned','rescheduled') AND ${t.status} = ${t.kind}))`),
    unique('notification_instance').on(t.familyId, t.taskId, t.requestVersion, t.recipientId),
    index('notification_inbox').on(t.familyId, t.recipientId, t.createdAt, t.id),
  ],
);
