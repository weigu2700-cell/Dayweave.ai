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
import { registerRequestLogging } from './common/logging/request-logging.js';
import type { Environment } from './config/environment.js';
import { configureHttpSecurity } from './config/http-security.js';

export async function createApp(stream?: FastifyLoggerOptions['stream']) {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    createAdapter(stream),
  );
  return configureApp(app);
}

export function createAdapter(stream?: FastifyLoggerOptions['stream']) {
  return new FastifyAdapter({
    logger: { base: null, ...(stream && { stream }) },
    logController: new LogController({ disableRequestLogging: true }),
    requestIdHeader: false,
    genReqId: () => randomUUID(),
  });
}

export function configureApp(app: NestFastifyApplication) {
  const config = app.get(ConfigService<Environment, true>);
  configureHttpSecurity(app, config);
  const server = app.getHttpAdapter().getInstance();
  server.log.level = config.get('LOG_LEVEL', { infer: true });
  registerRequestLogging(server);
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new HttpExceptionFilter(app.getHttpAdapter()));
  app.enableShutdownHooks();
  return app;
}
