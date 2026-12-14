import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { createApp } from '../src/bootstrap.js';

describe('Server (e2e)', () => {
  let app: NestFastifyApplication;
  let initialSigtermListeners: number;

  beforeAll(async () => {
    initialSigtermListeners = process.listenerCount('SIGTERM');
    app = await createApp();
    await app.init();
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
    expect(response.json()).toEqual({ status: 'ok' });
  });

  it.each(['/health', '/api/api/health'])(
    'returns 404 for GET %s',
    async (url) => {
      const response = await app.inject({ method: 'GET', url });
      expect(response.statusCode).toBe(404);
    },
  );
});
