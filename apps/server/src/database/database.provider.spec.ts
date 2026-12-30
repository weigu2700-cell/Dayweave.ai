import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment.js';
import { Database } from './database.provider.js';

it('closes the pool after a failed probe and tolerates subsequent Nest shutdown', async () => {
  const config = new ConfigService<Environment, true>({
    DATABASE_URL: 'postgres://localhost/dayweave_test',
  });
  const database = new Database(config);
  const pool = database.db.$client;

  vi.spyOn(pool, 'query').mockImplementationOnce(() => {
    throw new Error('private-probe');
  });

  await expect(database.onModuleInit()).rejects.toThrow(/^数据库连接检查失败$/);
  expect(pool.ended).toBe(true);
  await database.onModuleDestroy();
});
