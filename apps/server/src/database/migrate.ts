import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';

export async function withMigrationDatabase(
  target: 'dev' | 'test',
  run: (db: NodePgDatabase) => Promise<void>,
) {
  const name = `dayweave_${target}`;
  const port = target === 'dev' ? 55432 : 55433;
  const url = URL.parse(process.env.DATABASE_URL ?? '');

  if (
    !url ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    url.hostname !== '127.0.0.1' ||
    url.port !== String(port) ||
    url.username !== name ||
    url.pathname !== `/${name}` ||
    !url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error('拒绝迁移：连接地址与本地目标不符');
  }

  // Pass fixed fields to pg so connection parameters cannot redirect the target.
  const client = new Client({
    host: '127.0.0.1',
    port,
    user: name,
    database: name,
    password: decodeURIComponent(url.password),
    connectionTimeoutMillis: 3000,
  });

  try {
    await client.connect();
    const { rows } = await client.query<{ db: string; role: string }>(
      'SELECT current_database() AS db, current_user AS role',
    );

    if (rows[0]?.db !== name || rows[0].role !== name) {
      throw new Error('拒绝迁移：数据库身份不符');
    }

    await run(drizzle({ client }));
  } finally {
    await client.end();
  }
}

if (import.meta.main) {
  const folder = new URL('../../drizzle/', import.meta.url);

  if ((process.env.NODE_ENV ?? 'development') !== 'development') {
    console.error('仅允许开发环境执行本地迁移');
    process.exitCode = 1;
  } else if (!existsSync(new URL('meta/_journal.json', folder))) {
    console.error('缺少迁移记录，请先生成并审查迁移文件');
    process.exitCode = 1;
  } else {
    try {
      await withMigrationDatabase('dev', (db) =>
        migrate(db, { migrationsFolder: fileURLToPath(folder) }),
      );
      console.log('开发数据库迁移完成');
    } catch {
      console.error('开发数据库迁移失败，请检查本地连接、迁移文件及数据库状态');
      process.exitCode = 1;
    }
  }
}
