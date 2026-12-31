import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Database } from '../../src/database/database.provider.js';
import { LocalInbox } from '../../src/modules/auth/local-inbox.js';
import { withFamilySchema } from './family-schema.js';

export interface LocalAuthFixture {
  app: NestFastifyApplication;
  db: NodePgDatabase;
  inbox: string;
  logs: string[];
}

export function withLocalAuth(
  run: (fixture: LocalAuthFixture) => Promise<void>,
) {
  return withFamilySchema(async (db) => {
    vi.stubEnv('LOCAL_AUTH', 'true');
    vi.stubEnv('HOST', '127.0.0.1');
    vi.stubEnv('CORS_ORIGINS', 'http://localhost:3000');
    vi.stubEnv('LOG_LEVEL', 'info');

    try {
      // 配置在导入 AppModule 时加载，使用运行迁移的同一条隔离连接。
      const { AppModule } = await import('../../src/app.module.js');
      const { createAdapter, configureApp } =
        await import('../../src/bootstrap.js');
      const module = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(Database)
        .useValue({ db })
        .compile();
      const logs: string[] = [];
      const adapter = createAdapter({ write: (line) => logs.push(line) });
      const app = module.createNestApplication<NestFastifyApplication>(adapter);

      try {
        await configureApp(app).init();
        await run({ app, db, inbox: app.get(LocalInbox).directory, logs });
      } finally {
        await app.close();
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });
}
