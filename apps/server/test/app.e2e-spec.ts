import { inspect } from 'node:util';
import {
  BadRequestException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createApp } from '../src/bootstrap.js';

describe('Server (e2e)', () => {
  let app: NestFastifyApplication;
  let initialSigtermListeners: number;

  beforeAll(async () => {
    initialSigtermListeners = process.listenerCount('SIGTERM');
    app = await createApp();
    await app.init();

    // Only this test instance exposes routes that deliberately throw.
    const server = app.getHttpAdapter().getInstance();
    server.get('/bad-request', () => {
      throw new BadRequestException({ message: 'private-input', extra: true });
    });
    server.get('/unauthorized', (_, reply) => {
      reply.header('WWW-Authenticate', 'Bearer');
      throw new UnauthorizedException();
    });
    server.get('/unavailable', (_, reply) => {
      reply.header('Retry-After', '60');
      throw new ServiceUnavailableException('private-config');
    });
    server.get('/unknown', () => {
      throw new Error('private-config at /internal/server.ts');
    });
  });

  afterAll(async () => {
    await app.close();
    expect(process.listenerCount('SIGTERM')).toBe(initialSigtermListeners);
  });

  it('registers a shutdown handler for SIGTERM', () => {
    expect(process.listenerCount('SIGTERM')).toBeGreaterThan(
      initialSigtermListeners,
    );
  });

  it('GET /api/health', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/^application\/json\b/);
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it.each(['/health', '/api/api/health'])(
    'returns 404 for GET %s',
    async (url) => {
      const response = await app.inject({ method: 'GET', url });
      expect(response.statusCode).toBe(404);
    },
  );

  it.each([
    ['/api/missing?token=private-input', 404, 'Not Found'],
    ['/bad-request', 400, 'Bad Request'],
    ['/unauthorized', 401, 'Unauthorized'],
    ['/unavailable', 503, 'Service Unavailable'],
    ['/unknown', 500, 'Internal Server Error'],
  ] as const)(
    'returns problem details for GET %s',
    async (url, status, title) => {
      const response = await app.inject({ method: 'GET', url });
      expect(response.statusCode).toBe(status);
      expect(response.headers['content-type']?.split(';')[0]).toBe(
        'application/problem+json',
      );
      expect(response.json()).toEqual({ type: 'about:blank', title, status });
    },
  );

  it('preserves authentication and retry headers', async () => {
    const unauthorized = await app.inject('/unauthorized');
    expect(unauthorized.headers['www-authenticate']).toBe('Bearer');
    const unavailable = await app.inject('/unavailable');
    expect(unavailable.headers['retry-after']).toBe('60');
  });

  it.each(['/unknown', '/unavailable'])(
    'logs GET %s errors without exposing the exception',
    async (url) => {
      const log = vi.spyOn(Logger, 'error');
      try {
        await app.inject(url);
        expect(log).toHaveBeenCalled();
        expect(inspect(log.mock.calls)).not.toContain('private-config');
      } finally {
        log.mockRestore();
      }
    },
  );
});
