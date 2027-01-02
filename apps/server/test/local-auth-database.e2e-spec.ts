import { eq, sql } from 'drizzle-orm';
import { users } from '../src/database/schema/families.js';
import { withLocalAuth } from './fixtures/local-auth.js';

it('并发请求使用同一测试 schema 的不同连接，互相看不到未提交的写入', () =>
  withLocalAuth(async ({ db }) => {
    const session = sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`;

    const id = await db.transaction(async (tx) => {
      const [writer] = (await tx.execute(session)).rows;
      const [user] = await tx.insert(users).values({}).returning({ id: users.id });

      if (!writer || !user) {
        throw new Error('未能建立测试事务');
      }

      // 通过根 db 模拟独立请求，不能复用 tx 持有的会话。
      const [reader] = (await db.execute(session)).rows;
      expect(writer.name).toMatch(/^family_test_/);
      expect(reader?.name).toBe(writer.name);
      expect(reader?.pid).not.toBe(writer.pid);
      expect(await db.select().from(users).where(eq(users.id, user.id))).toHaveLength(0);
      return user.id;
    });

    expect(await db.select().from(users).where(eq(users.id, id))).toHaveLength(1);
  }));
