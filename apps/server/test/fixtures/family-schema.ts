import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { withMigrationDatabase } from '../../src/database/migrate.js';

export function withFamilySchema(run: (db: NodePgDatabase, schema: string) => Promise<void>) {
  return withMigrationDatabase('test', async (db) => {
    const schema = `family_test_${randomUUID()}`;
    const id = sql.identifier(schema);
    await db.execute(sql`CREATE SCHEMA ${id}`);

    try {
      await db.execute(sql`SET search_path TO ${id}`);
      await migrate(db, {
        migrationsFolder: './drizzle',
        migrationsSchema: schema,
      });
      await run(db, schema);
    } finally {
      await db.execute(sql`DROP SCHEMA ${id} CASCADE`);
    }
  });
}
