import { randomUUID } from 'node:crypto';
import { withLocalAuth } from './fixtures/local-auth.js';

it('restricts inbox routes to approved origins and never caches private responses', () =>
  withLocalAuth(async ({ app }) => {
    const origin = 'http://localhost:3000';
    const inbox = '/api/families/' + randomUUID() + '/notifications';
    const read = inbox + '/' + randomUUID() + '/read';

    function preflight(url: string, method: string, source = origin) {
      return app.inject({
        method: 'OPTIONS', url,
        headers: { origin: source, 'access-control-request-method': method, 'access-control-request-headers': 'Authorization' },
      });
    }

    for (const method of ['GET', 'HEAD', 'PATCH'] as const) {
      const url = method === 'PATCH' ? read : inbox + '?filter=unread';
      const allowed = await preflight(url, method);
      expect(allowed.statusCode).toBe(204);
      expect(allowed.headers['access-control-allow-origin']).toBe(origin);
      expect(allowed.headers['access-control-allow-methods']).toBe(method === 'PATCH' ? 'PATCH' : 'GET, HEAD');
      expect(allowed.headers['access-control-allow-headers']).toMatch(/authorization/i);
      const anonymous = await app.inject({ method, url, headers: { origin } });
      expect(anonymous.statusCode).toBe(401);
      expect(anonymous.headers['cache-control']).toBe('no-store');

      const foreign = 'https://other.example.test';
      expect((await preflight(url, method, foreign)).headers['access-control-allow-origin']).toBeUndefined();
      const denied = await app.inject({ method, url, headers: { origin: foreign } });
      expect(denied.statusCode).toBe(403);
      expect(denied.headers['cache-control']).toBe('no-store');
    }

    expect((await preflight(inbox, 'POST')).headers['access-control-allow-origin']).toBeUndefined();
    expect((await preflight(read, 'GET')).headers['access-control-allow-origin']).toBeUndefined();
  }));
