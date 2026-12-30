import { createFamilyResponseSchema } from '@dayweave/contracts';
import { SessionsService } from '../src/modules/sessions/sessions.service.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const url = '/api/families';
const input = { name: ' 我们家 ', displayName: ' 阿南 ' };

it('creates an owner and scopes both reads to the current account', () =>
  withFamilyHttp(async ({ owner, other, otherId, logs }) => {
    const created = await owner('POST', url, input);
    expect(created.statusCode).toBe(201);
    const ids = createFamilyResponseSchema.parse(created.json());
    const detail = `${url}/${ids.familyId}`;
    const family = {
      ...ids,
      name: '我们家',
      displayName: '阿南',
      role: 'owner',
    };
    const list = await owner('GET', `${url}?userId=${otherId}`);
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([family]);
    const current = await owner('GET', detail);
    expect(current.statusCode).toBe(200);
    expect(current.headers['cache-control']).toBe('no-store');
    expect(current.json()).toEqual(family);
    expect((await other('GET', url)).json()).toEqual([]);
    const denied = await other('GET', detail);
    expect(denied.statusCode).toBe(404);
    expect(denied.json()).toEqual({
      type: 'about:blank',
      title: 'Not Found',
      status: 404,
    });
    expect((await other('GET', url + '/invalid')).statusCode).toBe(400);

    for (const value of ['我们家', '阿南', ids.familyId])
      expect(logs.join('')).not.toContain(value);
  }));

it('rejects missing and revoked sessions before handling family requests', () =>
  withFamilyHttp(async ({ app, owner }) => {
    expect((await owner('DELETE', '/api/auth/session')).statusCode).toBe(204);

    for (const method of ['GET', 'POST'] as const) {
      const denied = await app.inject({ method, url });
      expect(denied.statusCode).toBe(401);
      expect(denied.headers['www-authenticate']).toBe('Bearer');
      const revoked = await owner(
        method,
        url,
        method === 'POST' ? input : undefined,
      );
      expect(revoked.statusCode).toBe(401);
    }

    expect((await owner('GET', url + '/invalid')).statusCode).toBe(401);
  }));

it('rejects forged identities, untrusted origins and non-JSON writes', () =>
  withFamilyHttp(async ({ app, owner, ownerId, otherId }) => {
    const forged = await owner('POST', url, { ...input, userId: otherId });
    expect(forged.statusCode).toBe(400);
    expect(forged.headers['content-type']).toMatch(
      /^application\/problem\+json/,
    );
    const { token } = await app.get(SessionsService).issue(ownerId);
    const authorization = `Bearer ${token}`;
    const foreign = await app.inject({
      method: 'POST',
      url,
      headers: { authorization, origin: 'https://other.example.test' },
      payload: input,
    });
    expect(foreign.statusCode).toBe(403);
    const text = await app.inject({
      method: 'POST',
      url,
      headers: { authorization, 'content-type': 'text/plain' },
      payload: JSON.stringify(input),
    });
    expect(text.statusCode).toBe(415);

    for (const [type, status] of [
      ['application/json', 400],
      ['application/xml', 415],
    ] as const) {
      const rejected = await app.inject({
        method: 'POST',
        url,
        headers: { authorization, 'content-type': type },
        payload: '{',
      });
      expect(rejected.statusCode).toBe(status);
      expect(rejected.headers['cache-control']).toBe('no-store');
    }

    expect((await owner('GET', url)).json()).toEqual([]);
  }));

it('limits cross-origin family requests to registered paths and methods', () =>
  withFamilyHttp(async ({ app }) => {
    const origin = 'http://localhost:3000';
    const preflight = (path: string, method: string) =>
      app.inject({
        method: 'OPTIONS',
        url: path,
        headers: {
          origin,
          'access-control-request-method': method,
          'access-control-request-headers': 'Authorization, Content-Type',
        },
      });

    for (const method of ['GET', 'HEAD']) {
      const read = await preflight(url + '/id', method);
      expect(read.statusCode).toBe(204);
      expect(read.headers['access-control-allow-origin']).toBe(origin);
      expect(read.headers['access-control-allow-headers']).toContain(
        'Authorization',
      );
    }

    const allowed = await preflight(url, 'POST');
    expect(allowed.statusCode).toBe(204);
    expect(allowed.headers).toMatchObject({
      'access-control-allow-origin': origin,
      'access-control-allow-headers': 'Content-Type, Authorization',
    });

    for (const path of [
      url + '/id',
      url + '-other',
      url + '/id/unknown',
      '/api/health',
    ]) {
      const denied = await preflight(path, 'POST');
      expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    }
  }));
