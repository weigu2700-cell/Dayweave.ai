import { integer, pgTable } from 'drizzle-orm/pg-core';

export const probe = pgTable('migration_probe', {
  id: integer('id').primaryKey(),
});
