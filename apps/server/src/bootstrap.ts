import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { type FastifyLoggerOptions, LogController } from 'fastify';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import {
  handleRoutingError,
  registerRequestLogging,
} from './common/logging/request-logging.js';
import type { Environment } from './config/environment.js';
import { configureHttpSecurity } from './config/http-security.js';

export async function createApp(adapter = createAdapter()) {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    adapter,
    // 初始配置及监听错误由启动入口统一分类，避免框架先输出原始异常。
    { logger: false, abortOnError: false },
  );
  return configureApp(app);
}

export function createAdapter(stream?: FastifyLoggerOptions['stream']) {
  return new FastifyAdapter({
    logger: {
      base: null,
      redact: { paths: ['req', 'res', 'err'], remove: true },
      ...(stream && { stream }),
    },
    frameworkErrors: handleRoutingError,
    logController: new LogController({ disableRequestLogging: true }),
    requestIdHeader: false,
    genReqId: () => randomUUID(),
  });
}

export function configureApp(app: NestFastifyApplication) {
  const config = app.get(ConfigService<Environment, true>);
  const server = app.getHttpAdapter().getInstance();
  server.log.level = config.get('LOG_LEVEL', { infer: true });
  registerRequestLogging(server);
  configureHttpSecurity(app, config);
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new HttpExceptionFilter(app.getHttpAdapter()));
  app.enableShutdownHooks();
  return app;
}
