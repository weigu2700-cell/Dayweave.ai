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
  if (!origins.length) return;

  const methods = ['GET', 'HEAD'];
  app.enableCors({
    // Let the security and request ID hooks run before preflight can finish.
    hook: 'preParsing',
    delegator(request, done) {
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
        allowedHeaders: ['Content-Type'],
        exposedHeaders: ['X-Request-ID'],
      });
    },
  });
}
