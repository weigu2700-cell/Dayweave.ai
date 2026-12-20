import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { Environment } from '../config/environment.js';

export type DatabaseTransaction = Parameters<
  Parameters<Database['db']['transaction']>[0]
>[0];

@Injectable()
export class Database implements OnModuleInit, OnModuleDestroy {
  readonly db;

  constructor(config: ConfigService<Environment, true>) {
    const pool = new Pool({
      connectionString: config.get('DATABASE_URL', { infer: true }),
      connectionTimeoutMillis: 3000,
    });
    pool.on('error', () => Logger.error('数据库空闲连接异常', Database.name));
    this.db = drizzle({ client: pool });
  }

  async onModuleInit() {
    try {
      const probe = { text: 'SELECT 1', query_timeout: 3000 };
      await this.db.$client.query(probe);
    } catch {
      await this.onModuleDestroy();
      throw new Error('数据库连接检查失败');
    }
  }

  async onModuleDestroy() {
    const pool = this.db.$client;
    if (!pool.ending) await pool.end();
  }
}
