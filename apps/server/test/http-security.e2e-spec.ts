import type { NestFastifyApplication } from '@nestjs/platform-fastify';

describe('HTTP security', () => {
  let app: NestFastifyApplication;
  const url = '/api/health';
  const origin = 'https://app.example.org';

  beforeAll(async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('CORS_ORIGINS', `${origin}, https://admin.example.org`);
    const { createApp } = await import('../src/bootstrap.js');
    app = await createApp();
    await app.init();
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await app.close();
  });

  it('does not register private plans when local authentication is disabled', async () => {
    expect((await app.inject({ url: '/api/personal-plans' })).statusCode).toBe(404);
  });

  it('limits cross-origin reads and applies security headers', async () => {
    const res = await app.inject({ url, headers: { origin } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    expect(res.headers).toMatchObject({
      'access-control-allow-origin': origin,
      'access-control-expose-headers': 'X-Request-ID',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'SAMEORIGIN',
      'strict-transport-security': expect.stringMatching(/^max-age=[1-9]\d*$/),
    });
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it.each(['GET', 'HEAD'])('allows %s preflight', async (method) => {
    const headers = {
      origin: 'https://admin.example.org',
      'access-control-request-method': method,
      'access-control-request-headers': 'Content-Type',
    };
    const res = await app.inject({ method: 'OPTIONS', url, headers });
    expect(res.statusCode).toBe(204);
    expect(res.headers).toMatchObject({
      'access-control-allow-origin': headers.origin,
      'access-control-allow-methods': 'GET, HEAD',
      'access-control-allow-headers': 'Content-Type',
      'x-request-id': expect.any(String),
      'x-content-type-options': 'nosniff',
    });
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it.each([{}, { origin: origin + '.invalid' }])(
    'serves GET without granting CORS to %j',
    async (headers) => {
      const res = await app.inject({ url, headers });
      expect(res.statusCode).toBe(200);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    },
  );

  it.each([
    [origin + '.invalid', 'GET'],
    [origin, 'POST'],
  ])('denies preflight for %s %s', async (source, method) => {
    const headers = { origin: source, 'access-control-request-method': method };
    const res = await app.inject({ method: 'OPTIONS', url, headers });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('keeps problem details readable by allowed origins', async () => {
    const res = await app.inject({ url: '/missing', headers: { origin } });
    expect(res.statusCode).toBe(404);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
    expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
    expect(res.json()).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
    });
  });
});
