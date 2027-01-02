import {
  ForbiddenException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Environment } from './environment.js';

// 实际请求使用路由模板，跨域预检使用具体路径。两者共用同一份方法白名单。
function privateMethods(path: string) {
  if (path === '/api/plan-shares' || path === '/api/auth/profile') {
    return ['GET', 'HEAD', 'PATCH'];
  }

  if (path === '/api/personal-plans/trash') {
    return ['GET', 'HEAD'];
  }

  if (/^\/api\/personal-(?:plans|goals)\/[^/]+$/.test(path)) {
    return ['PATCH'];
  }

  if (path === '/api/families' || path === '/api/personal-plans' || path === '/api/personal-goals') {
    return ['GET', 'HEAD', 'POST'];
  }

  if (/^\/api\/families\/[^/]+$/.test(path)) {
    return ['GET', 'HEAD'];
  }

  if (/^\/api\/families\/[^/]+\/(?:members|invitations|tasks|polls)$/.test(path)) {
    return ['GET', 'HEAD', 'POST'];
  }

  if (/^\/api\/families\/[^/]+\/members\/[^/]+$/.test(path)) {
    return ['PATCH', 'DELETE'];
  }

  if (/^\/api\/families\/[^/]+\/members\/[^/]+\/leave$/.test(path)) {
    return ['POST'];
  }

  if (/^\/api\/families\/[^/]+\/invitations\/[^/]+$/.test(path)) {
    return ['DELETE'];
  }

  if (/^\/api\/families\/[^/]+\/polls\/[^/]+\/task$/.test(path)) {
    return ['POST'];
  }

  if (/^\/api\/families\/[^/]+\/(?:polls\/[^/]+|notifications\/[^/]+\/read)$/.test(path)) {
    return ['PATCH'];
  }

  if (/^\/api\/families\/[^/]+\/note$/.test(path)) {
    return ['GET', 'HEAD', 'PATCH'];
  }

  if (/^\/api\/families\/[^/]+\/(?:tasks\/trash|changes|notifications)$/.test(path)) {
    return ['GET', 'HEAD'];
  }

  if (/^\/api\/families\/[^/]+\/tasks\/[^/]+(?:\/assignee|\/handoff|\/trash|\/steps\/[^/]+)?$/.test(path)) {
    return ['PATCH'];
  }

  if (/^\/api\/families\/[^/]+\/task-drafts$/.test(path)) {
    return ['POST'];
  }

  if (path === '/api/family-invitations/accept') {
    return ['POST'];
  }

  return undefined;
}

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

    // 在解析正文和鉴权前设置，失败响应同样不得缓存。
    server.addHook('onRequest', async (request, reply) => {
      const path = request.routeOptions.url ?? '';

      if (emailPaths.includes(path) || path === sessionPath || privateMethods(path)) {
        reply.header('Cache-Control', 'no-store');
      }
    });

    server.addHook('preValidation', async (request) => {
      const path = request.routeOptions.url ?? '';
      const email = emailPaths.includes(path);
      const methodsForUser = privateMethods(path);

      if (!email && !methodsForUser && path !== sessionPath) {
        return;
      }

      const { origin, 'content-type': type } = request.headers;

      if (origin !== undefined && !origins.includes(origin)) {
        throw new ForbiddenException();
      }

      const needsJson = email || (methodsForUser && request.body !== undefined);

      if (needsJson && (!type || !/^application\/json(?:\s*;|$)/i.test(type))) {
        throw new UnsupportedMediaTypeException();
      }
    });
  }

  if (!origins.length) {
    return;
  }

  app.enableCors({
    // Let the security and request ID hooks run before preflight can finish.
    hook: 'preParsing',

    delegator(request, done) {
      const path = request.url.split('?', 1)[0];
      const email = localAuth && emailPaths.includes(path ?? '');
      const session = localAuth && path === sessionPath;
      const methodsForUser = localAuth ? privateMethods(path ?? '') : undefined;
      const methods = methodsForUser ?? (email ? ['POST'] : ['GET', 'HEAD']);
      const allowedHeaders = session ? ['Authorization'] : ['Content-Type'];

      if (methodsForUser) {
        allowedHeaders.push('Authorization');
      }

      if (session) {
        methods.push('DELETE');
      }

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
        allowedHeaders,
        exposedHeaders: ['X-Request-ID'],
      });
    },
  });
}
