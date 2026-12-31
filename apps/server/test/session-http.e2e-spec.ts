import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import {
  emailLoginResponseSchema,
  sessionResponseSchema,
} from '@dayweave/contracts/auth';
import { users } from '../src/database/schema/families.js';
import { sessions } from '../src/database/schema/sessions.js';
import { SessionsService } from '../src/modules/sessions/sessions.service.js';
import { withLocalAuth } from './fixtures/local-auth.js';

const url = '/api/auth/session';
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

it('restores an email login and signs out only the presented session', () =>
  withLocalAuth(async ({ app, db, inbox, logs }) => {
    const email = 'adult@example.test';
    const post = (path: string, payload: Record<string, string>) =>
      app.inject({ method: 'POST', url: `/api/auth/email/${path}`, payload });
    expect((await post('code', { email })).statusCode).toBe(204);
    const code = (await readFile(join(inbox, email), 'utf8')).trim();
    const login = await post('login', { email, code });
    expect(login.statusCode).toBe(200);
    const { token, expiresAt } = emailLoginResponseSchema.parse(login.json());
    const [user] = await db.select().from(users);
    assert(user);
    const headers = bearer(token);
    const current = await app.inject({ url: `${url}?userId=forged`, headers });
    expect(current.statusCode).toBe(200);
    expect(current.headers['cache-control']).toBe('no-store');
    expect(sessionResponseSchema.parse(current.json())).toEqual({
      userId: user.id,
      expiresAt,
    });

    const head = await app.inject({ method: 'HEAD', url, headers });
    expect(head.statusCode).toBe(200);
    expect(head.body).toBe('');
    const anonymous = await app.inject({ method: 'HEAD', url });
    expect(anonymous.statusCode).toBe(401);
    const phone = await app.get(SessionsService).issue(user.id);
    const foreign = await app.inject({
      method: 'DELETE',
      url,
      headers: { ...headers, origin: 'https://other.example.test' },
    });
    expect(foreign.statusCode).toBe(403);
    const logout = await app.inject({ method: 'DELETE', url, headers });
    expect(logout.statusCode).toBe(204);
    expect(logout.body).toBe('');

    for (const method of ['GET', 'DELETE'] as const) {
      const revoked = await app.inject({ method, url, headers });
      expect(revoked.statusCode).toBe(401);
      expect(revoked.headers['www-authenticate']).toBe('Bearer');
    }

    const other = await app.inject({ url, headers: bearer(phone.token) });
    expect(other.statusCode).toBe(200);

    for (const value of [email, token, phone.token])
      expect(logs.join('')).not.toContain(value);
  }));

it('requires a valid bearer header for both session operations', () =>
  withLocalAuth(async ({ app, db, logs }) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    const service = app.get(SessionsService);
    const { token } = await service.issue(user.id);

    async function denied(authorization?: string) {
      for (const method of ['GET', 'DELETE'] as const) {
        const res = await app.inject({
          method,
          url: authorization ? url : `${url}?token=${token}`,
          headers: authorization
            ? { authorization }
            : { cookie: `session=${token}` },
        });
        expect(res.statusCode).toBe(401);
        expect(res.headers['www-authenticate']).toBe('Bearer');
        expect(res.json()).toEqual({
          type: 'about:blank',
          title: 'Unauthorized',
          status: 401,
        });
      }
    }

    await denied();
    expect(logs.join('')).not.toContain(token);
    await denied(`Basic ${token}`);
    await denied(`Bearer ${token}, Bearer ${token}`);
    await denied('Bearer invalid');
    await db.update(sessions).set({ expiresAt: sql`statement_timestamp()` });
    await denied(`Bearer ${token}`);
    const fresh = await service.issue(user.id);
    await db.update(users).set({ status: 'disabled' });
    await denied(`Bearer ${fresh.token}`);
  }));

it('rejects duplicate Authorization fields on a real connection', () =>
  withLocalAuth(async ({ app, db }) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    const { token } = await app.get(SessionsService).issue(user.id);
    await app.listen(0, '127.0.0.1');
    const address = await app.getUrl();
    const value = `Bearer ${token}`;

    const status = await new Promise<number | undefined>((resolve, reject) => {
      const headers = [
        'Host',
        new URL(address).host,
        'Authorization',
        value,
        'Authorization',
        value,
      ];

      const req = request(new URL(url, address), { headers }, (response) => {
        response.resume();
        resolve(response.statusCode);
      });

      req.on('error', reject);
      req.end();
    });

    expect(status).toBe(401);
  }));

it('keeps database failures distinct from invalid credentials', () =>
  withLocalAuth(async ({ app, db }) => {
    await db.execute(sql`ALTER TABLE sessions RENAME TO unavailable_sessions`);
    const headers = bearer('x'.repeat(43));

    for (const method of ['GET', 'DELETE'] as const) {
      const res = await app.inject({ method, url, headers });
      expect(res.statusCode).toBe(500);
      expect(res.headers['www-authenticate']).toBeUndefined();
      expect(res.json()).toEqual({
        type: 'about:blank',
        title: 'Internal Server Error',
        status: 500,
      });
    }
  }));

it('allows session preflight for the configured web origin', () =>
  withLocalAuth(async ({ app }) => {
    const origin = 'http://localhost:3000';

    for (const method of ['GET', 'HEAD', 'DELETE']) {
      const headers = {
        origin,
        'access-control-request-method': method,
        'access-control-request-headers': 'Authorization',
      };
      const res = await app.inject({ method: 'OPTIONS', url, headers });
      expect(res.statusCode).toBe(204);
      expect(res.headers).toMatchObject({
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'GET, HEAD, DELETE',
        'access-control-allow-headers':
          expect.stringContaining('Authorization'),
      });
    }
  }));
