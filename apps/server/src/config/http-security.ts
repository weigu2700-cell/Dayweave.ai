import {
  ForbiddenException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Environment } from './environment.js';

export function configureHttpSecurity(
  app: NestFastifyApplication,
  config: ConfigService<Environment, true>,
) {
  const mode = config.get('NODE_ENV', { infer: true });
  app.useSecurityHeaders({
    strictTransportSecurity: mode === 'production' && {
      includeSubDomains: false,
    },
  });

  const origins =
    config.get('CORS_ORIGINS', { infer: true }) ??
    (mode === 'development' ? ['http://localhost:3000'] : []);
  const localAuth = config.get('LOCAL_AUTH', { infer: true }) === 'true';
  const emailPaths = ['/api/auth/email/code', '/api/auth/email/login'];
  const sessionPath = '/api/auth/session';
  if (localAuth) {
    // 普通表单无需预检，必须在写入验证码之前拒绝未授权来源。
    const server = app.getHttpAdapter().getInstance();
    server.addHook('preValidation', async (request) => {
      const path = request.routeOptions.url;
      const email = emailPaths.includes(path ?? '');
      if (!email && path !== sessionPath) return;
      const { origin, 'content-type': type } = request.headers;
      if (origin !== undefined && !origins.includes(origin))
        throw new ForbiddenException();
      if (email && (!type || !/^application\/json(?:\s*;|$)/i.test(type)))
        throw new UnsupportedMediaTypeException();
    });
  }
  if (!origins.length) return;

  app.enableCors({
    // Let the security and request ID hooks run before preflight can finish.
    hook: 'preParsing',
    delegator(request, done) {
      const path = request.url.split('?', 1)[0];
      const email = localAuth && emailPaths.includes(path ?? '');
      const session = localAuth && path === sessionPath;
      const methods = email ? ['POST'] : ['GET', 'HEAD'];
      if (session) methods.push('DELETE');
      const origin = request.headers.origin;
      const method =
        request.method === 'OPTIONS'
          ? request.headers['access-control-request-method']
          : request.method;
      const allowed =
        !!origin &&
        origins.includes(origin) &&
        typeof method === 'string' &&
        methods.includes(method);
      done(null, {
        origin: allowed,
        credentials: false,
        methods,
        allowedHeaders: session ? ['Authorization'] : ['Content-Type'],
        exposedHeaders: ['X-Request-ID'],
      });
    },
  });
}
