import { ConfigService } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createAdapter, createApp } from './bootstrap.js';
import {
  runtimeLogger,
  startupFailure,
} from './common/logging/server-logging.js';
import type { Environment } from './config/environment.js';
import { LocalInbox } from './modules/auth/local-inbox.js';

const adapter = createAdapter();
const { log } = adapter.getInstance();
let app: NestFastifyApplication | undefined;

try {
  app = await createApp(adapter);
  const config = app.get(ConfigService<Environment, true>);

  await app.listen({
    port: config.get('PORT', { infer: true }),
    host: config.get('HOST', { infer: true }),
    listenTextResolver: () => '服务已启动',
  });

  app.useLogger(runtimeLogger(log));

  if (config.get('LOCAL_AUTH', { infer: true }) === 'true') {
    log.info(`本机测试收件箱目录 ${app.get(LocalInbox).directory}`);
  }
} catch (error) {
  process.exitCode = 1;

  if (process.env.LOG_LEVEL !== 'silent') {
    log.fatal(startupFailure(error));
  }

  try {
    await app?.close();
  } catch {
    log.error('启动失败后清理资源异常');
  }
}
