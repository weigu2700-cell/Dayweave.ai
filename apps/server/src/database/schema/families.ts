import { sql } from 'drizzle-orm';
import {
  check,
  pgTable,
  text,
  timestamp,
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
    id: uuid().defaultRandom().primaryKey(),
    nickname: varchar({ length: 50 }),
    avatarUrl: text('avatar_url'),
    status: text({ enum: ['active', 'disabled'] })
      .default('active')
      .notNull(),
    ...timestamps,
  },
  (t) => [
    check('valid_user_status', sql`${t.status} IN ('active', 'disabled')`),
  ],
);

export const families = pgTable(
  'families',
  {
    id: uuid().defaultRandom().primaryKey(),
    name: text().notNull(),
    ...timestamps,
  },
  (t) => [check('family_name_not_blank', sql`${t.name} ~ '[^[:space:]]'`)],
);

export const familyMembers = pgTable(
  'family_members',
  {
    id: uuid().defaultRandom().primaryKey(),
    familyId: uuid('family_id')
      .notNull()
      .references(() => families.id),
    userId: uuid('user_id').references(() => users.id),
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
    uniqueIndex('family_user_unique')
      .on(t.familyId, t.userId)
      .where(sql`${t.removedAt} IS NULL`),
    uniqueIndex('family_one_owner')
      .on(t.familyId)
      .where(sql`${t.role} = 'owner'`),
  ],
);
