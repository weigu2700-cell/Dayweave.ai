import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';
import { withMigrationDatabase } from '../src/database/migrate.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('refuses the development CLI in production without logging credentials', () => {
  const result = spawnSync(process.execPath, ['src/database/migrate.ts'], {
    env: {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://user:secret@localhost/db',
    },
    encoding: 'utf8',
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('仅允许开发环境');
  expect(result.stderr + result.stdout).not.toContain('secret');
});

it.each([
  'postgres://dayweave_test:x@example.org:55433/dayweave_test',
  'postgres://dayweave_test:x@127.0.0.1:55432/dayweave_test',
  'postgres://dayweave_dev:x@127.0.0.1:55433/dayweave_test',
  'postgres://dayweave_test:x@127.0.0.1:55433/dayweave_dev',
  'postgres://dayweave_test:x@127.0.0.1:55433/dayweave_test?host=other',
])('rejects an unsafe test target before connecting: %s', async (url) => {
  vi.stubEnv('DATABASE_URL', url);
  const connect = vi.spyOn(Client.prototype, 'connect');
  await expect(withMigrationDatabase('test', vi.fn())).rejects.toThrow(
    '连接地址',
  );
  expect(connect).not.toHaveBeenCalled();
});

it.each([
  { db: 'dayweave_test', role: 'unexpected' },
  { db: 'unexpected', role: 'dayweave_test' },
])('rejects identity %j before DDL and closes', async (identity) => {
  const run = vi.fn();
  const end = vi.spyOn(Client.prototype, 'end');
  vi.spyOn(Client.prototype, 'query').mockImplementationOnce(async () => ({
    rows: [identity],
  }));
  await expect(withMigrationDatabase('test', run)).rejects.toThrow(
    '数据库身份',
  );
  expect(run).not.toHaveBeenCalled();
  expect(end).toHaveBeenCalledOnce();
});

it('generates, rolls back, retries and replays an isolated migration', async () => {
  const folder = mkdtempSync('migration-');
  const schema = `migration_test_${randomUUID()}`;
  const id = sql.identifier(schema);
  const config = { migrationsFolder: folder, migrationsSchema: schema };

  try {
    execFileSync('drizzle-kit', [
      'generate',
      '--dialect=postgresql',
      '--name=probe',
      '--schema=./test/fixtures/migration.schema.ts',
      `--out=./${folder}`,
    ]);
    const file = `${folder}/0000_probe.sql`;
    const generated = readFileSync(file, 'utf8');

    await withMigrationDatabase('test', async (db) => {
      await db.execute(sql`CREATE SCHEMA ${id}`);

      try {
        await db.execute(sql`SET search_path TO ${id}`);
        const history = () =>
          db.execute(sql`SELECT 1 FROM __drizzle_migrations`);

        // Only the never-applied, temporary fixture is modified.
        writeFileSync(
          file,
          generated + '\n--> statement-breakpoint\nSELECT 1/0;',
        );
        await expect(migrate(db, config)).rejects.toMatchObject({
          cause: { code: '22012' }, // PostgreSQL division by zero
        });
        const probe = await db.execute(
          sql`SELECT to_regclass('migration_probe') AS name`,
        );
        expect(probe.rows).toEqual([{ name: null }]);
        expect((await history()).rowCount).toBe(0);

        writeFileSync(file, generated);
        await migrate(db, config);
        await db.execute(sql`INSERT INTO migration_probe VALUES (1)`);
        await migrate(db, config);
        expect((await history()).rowCount).toBe(1);
        expect(
          (await db.execute(sql`SELECT id FROM migration_probe`)).rows,
        ).toEqual([{ id: 1 }]);
      } finally {
        await db.execute(sql`DROP SCHEMA ${id} CASCADE`);
      }

      const result = await db.execute(
        sql`SELECT to_regnamespace(${schema}) AS name`,
      );
      expect(result.rows).toEqual([{ name: null }]);
    });
  } finally {
    rmSync(folder, { recursive: true });
  }
});
