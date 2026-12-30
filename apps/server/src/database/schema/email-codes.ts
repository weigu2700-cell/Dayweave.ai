import { sql } from 'drizzle-orm';
import { integer, pgTable, timestamp, varchar } from 'drizzle-orm/pg-core';

export const emailCodes = pgTable('email_codes', {
  email: varchar({ length: 254 }).primaryKey(),
  digest: varchar({ length: 64 }).notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true })
    .notNull()
    .default(sql`statement_timestamp()`),
  failures: integer().notNull().default(0),
  usedAt: timestamp('used_at', { withTimezone: true }),
});
