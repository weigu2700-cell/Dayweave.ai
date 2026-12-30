import assert from 'node:assert/strict';
import {
  BadRequestException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'drizzle-orm';
import { createAdapter, createApp } from '../src/bootstrap.js';
import { Database } from '../src/database/database.provider.js';

describe('Server (e2e)', () => {
  let app: NestFastifyApplication;
  let initialSigtermListeners: number;
  const logs: string[] = [];

  beforeAll(async () => {
    initialSigtermListeners = process.listenerCount('SIGTERM');
    app = await createApp(createAdapter({ write: (line) => logs.push(line) }));
    await app.init();

    // Only this test instance exposes routes that deliberately throw.
    const server = app.getHttpAdapter().getInstance();
    server.log.level = 'info';
    server.post('/probe/:id', () => ({ ok: true }));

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
    const pool = app.get(Database).db.$client;
    await app.close();
    expect(pool.ended).toBe(true);
    expect(process.listenerCount('SIGTERM')).toBe(initialSigtermListeners);
  });

  it('shares one pool and queries the isolated test database through Drizzle', async () => {
    const { db } = app.get(Database);
    expect(app.get(Database).db.$client).toBe(db.$client);
    const result = await db.execute(
      sql`SELECT 1 AS ok, current_database() AS name`,
    );
    expect(result.rows).toEqual([{ ok: 1, name: 'dayweave_test' }]);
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

  it('isolates concurrent IDs and writes one completion per request', async () => {
    logs.length = 0;
    const urls = [
      '/api/health',
      '/private-missing',
      '/unknown',
      '/unavailable',
    ];
    const responses = await Promise.all(
      urls.map((url) =>
        app.inject({
          method: 'GET',
          url,
          headers: {
            'x-request-id': 'private-forged',
            'request-id': 'private-forged',
          },
        }),
      ),
    );
    const ids = responses.map((response) => response.headers['x-request-id']);
    expect(new Set(ids).size).toBe(urls.length);
    expect(logs.join('')).not.toContain('private-');
    const entries = logs.map((line): unknown => JSON.parse(line));
    expect(entries).toHaveLength(responses.length);

    for (const [i, response] of responses.entries()) {
      const reqId = ids[i];
      expect(reqId).toMatch(
        /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/,
      );
      const statusCode = response.statusCode;
      expect(entries).toContainEqual(
        expect.objectContaining({
          reqId,
          method: 'GET',
          statusCode,
          durationMs: expect.any(Number),
          route: statusCode === 404 ? '未匹配' : urls[i],
          msg: '请求完成',
          level: statusCode >= 500 ? 50 : statusCode >= 400 ? 40 : 30,
        }),
      );
    }
  });

  it('correlates routing errors before onRequest without echoing the URL', async () => {
    logs.length = 0;
    const response = await app.inject('/private-%ZZ?token=private-query');
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
    });
    expect(response.headers['x-request-id']).toEqual(expect.any(String));
    expect(logs).toHaveLength(1);
    assert(logs[0]);
    expect(logs[0]).not.toContain('private-');
    expect(JSON.parse(logs[0])).toMatchObject({
      reqId: response.headers['x-request-id'],
      statusCode: 400,
      level: 40,
      durationMs: expect.any(Number),
      route: '未匹配',
    });
  });

  it('logs the route template without input, query, or credentials', async () => {
    logs.length = 0;
    const response = await app.inject({
      method: 'POST',
      url: '/probe/private-id?token=private-token',
      headers: {
        authorization: 'Bearer private-auth',
        cookie: 'sid=private-cookie',
      },
      payload: { password: 'private-password' },
    });
    expect(response.statusCode).toBe(200);
    expect(logs).toHaveLength(1);
    assert(logs[0]);
    expect(logs[0]).not.toContain('private-');
    expect(JSON.parse(logs[0])).toMatchObject({
      method: 'POST',
      route: '/probe/:id',
    });
  });
});
