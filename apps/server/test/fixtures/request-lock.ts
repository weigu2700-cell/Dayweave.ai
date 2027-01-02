import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

// 请求可能借用池中的任意连接。只匹配已访问本轮 schema 且正在等待当前事务的会话。
export async function waitForBlockedRequest(tx: Pick<NodePgDatabase, 'execute'>) {
  await vi.waitFor(async () => {
    const waiting = await tx.execute(sql`
      SELECT DISTINCT waiter.pid
      FROM pg_locks waiter
      JOIN pg_locks held ON held.pid = waiter.pid AND held.granted
      JOIN pg_class relation ON relation.oid = held.relation
      WHERE NOT waiter.granted
        AND relation.relnamespace = current_schema()::regnamespace
        AND pg_backend_pid() = ANY(pg_blocking_pids(waiter.pid))
    `);
    expect(waiting.rowCount).toBe(1);
  });
}
