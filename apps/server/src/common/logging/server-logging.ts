import type { LoggerService } from '@nestjs/common';
import type { FastifyBaseLogger } from 'fastify';
import { environmentSchema } from '../../config/environment.js';

export function startupFailure(error: unknown) {
  if (error instanceof Error) {
    const field = /^Config validation error: ([A-Z_]+)/.exec(
      error.message,
    )?.[1];

    if (field && Object.hasOwn(environmentSchema.shape, field)) {
      return `Config validation error: ${field}`;
    }

    if (error.message === '数据库连接检查失败') {
      return error.message;
    }

    if ('code' in error && error.code === 'EADDRINUSE') {
      return '服务端口已被占用';
    }
  }

  return '服务启动失败';
}

// Nest 可能传入完整异常、原始 URL 或配置，只转发固定事件。
export function runtimeLogger(log: FastifyBaseLogger): LoggerService {
  return {
    log: () => log.info('框架通知'),
    warn: () => log.warn('框架警告'),
    fatal: () => log.fatal('框架致命错误'),

    error(message: unknown) {
      log.error(message === '数据库空闲连接异常' ? message : '框架错误');
    },
  };
}
