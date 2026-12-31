import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { emailLoginResponseSchema } from '@dayweave/contracts/auth';
import { emailCodes } from '../src/database/schema/email-codes.js';
import { sessions } from '../src/database/schema/sessions.js';
import { EmailLoginService } from '../src/modules/auth/email-login.service.js';
import { withLocalAuth } from './fixtures/local-auth.js';

const codeUrl = '/api/auth/email/code';
const loginUrl = '/api/auth/email/login';
const origin = 'http://localhost:3000';

it('delivers only to the private test inbox and accepts a code once', () =>
  withLocalAuth(async ({ app, inbox, logs }) => {
    const email = 'tester@example.test';
    const file = join(inbox, email);
    const post = (url: string, payload: Record<string, string>) =>
      app.inject({ method: 'POST', url, payload, headers: { origin } });

    const external = await post(codeUrl, { email: 'tester@example.org' });
    expect(external.statusCode).toBe(400);
    const extra = await post(codeUrl, { email, userId: 'x' });
    expect(extra.statusCode).toBe(400);
    const first = await post(codeUrl, { email: ' Tester@EXAMPLE.TEST ' });
    expect(first).toMatchObject({ statusCode: 204, body: '' });
    const code = (await readFile(file, 'utf8')).trim();
    expect(code).toMatch(/^\d{6}$/);
    expect((await stat(inbox)).mode & 0o077).toBe(0);
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    const retry = await post(codeUrl, { email });
    expect(retry).toMatchObject({ statusCode: 204, body: '' });
    expect((await readFile(file, 'utf8')).trim()).toBe(code);

    const denied = async (input: Record<string, string>) => {
      const res = await post(loginUrl, input);
      expect(res.statusCode).toBe(401);
      expect(res.headers['content-type']).toContain('application/problem+json');
      const body = { type: 'about:blank', title: 'Unauthorized', status: 401 };
      expect(res.json()).toEqual(body);
    };

    // 外域邮箱即使没有验证码也会返回 401，必须验证请求在 HTTP 边界被拦截。
    const signIn = vi.spyOn(app.get(EmailLoginService), 'signIn');

    try {
      await denied({ email: 'tester@example.org', code });
      expect(signIn).not.toHaveBeenCalled();
    } finally {
      signIn.mockRestore();
    }

    await denied({ email, code: 'bad' });
    await denied({ email, code, userId: 'forged' });
    const login = await post(loginUrl, { email, code });
    expect(login.statusCode).toBe(200);
    expect(login.headers['cache-control']).toBe('no-store');
    expect(login.headers['access-control-allow-origin']).toBe(origin);
    const { token } = emailLoginResponseSchema.parse(login.json());
    await denied({ email, code });

    const output = logs.join('');
    expect(output).toContain(loginUrl);
    expect(output.toLowerCase()).not.toContain(email);
    expect(output).not.toContain(`"${code}"`);
    expect(output).not.toContain(token);
  }));

it('restricts cross-origin POST preflight to approved origins and email routes', () =>
  withLocalAuth(async ({ app }) => {
    const preflight = (url: string, source = origin) =>
      app.inject({
        method: 'OPTIONS',
        url,
        headers: {
          origin: source,
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'Content-Type',
        },
      });

    for (const url of [codeUrl, loginUrl]) {
      const res = await preflight(url);
      expect(res.statusCode).toBe(204);
      expect(res.headers).toMatchObject({
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'POST',
        'access-control-allow-headers': 'Content-Type',
      });
      expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    }

    const foreign = await preflight(codeUrl, 'https://other.example.test');
    expect(foreign.headers['access-control-allow-origin']).toBeUndefined();
    const health = await preflight('/api/health');
    expect(health.headers['access-control-allow-origin']).toBeUndefined();
  }));

it('blocks untrusted origins and form posts before they change login state', () =>
  withLocalAuth(async ({ app, db, inbox }) => {
    const email = 'local@example.test';
    const untrusted = 'https://other.example.test';
    const form = (source: string) =>
      app.inject({
        method: 'POST',
        url: codeUrl,
        headers: {
          origin: source,
          'content-type': 'application/x-www-form-urlencoded',
        },
        payload: new URLSearchParams({ email }).toString(),
      });
    expect((await form(untrusted)).statusCode).toBe(403);
    expect((await form(origin)).statusCode).toBe(415);
    expect(await readdir(inbox)).toEqual([]);
    expect(await db.$count(emailCodes)).toBe(0);

    const sent = await app.inject().post(codeUrl).payload({ email });
    expect(sent.statusCode).toBe(204);
    const code = await readFile(join(inbox, email), 'utf8');

    for (const attempt of [code, code === '000000' ? '000001' : '000000']) {
      const res = await app.inject({
        method: 'POST',
        url: loginUrl,
        headers: { origin: untrusted },
        payload: { email, code: attempt },
      });
      expect(res.statusCode).toBe(403);
    }

    expect(await db.select().from(emailCodes)).toMatchObject([
      { failures: 0, usedAt: null },
    ]);
    expect(await db.$count(sessions)).toBe(0);
  }));

it('keeps early authentication responses private and traceable', () =>
  withLocalAuth(async ({ app, logs }) => {
    const preflight = await app.inject({
      method: 'OPTIONS',
      url: loginUrl,
      headers: { origin, 'access-control-request-method': 'POST' },
    });
    const rejected = await app.inject({
      method: 'POST',
      url: codeUrl + '?token=private-query',
      headers: { origin: 'https://private-origin.example.test' },
      payload: { email: 'private-email@example.test' },
    });
    const unauthorized = await app.inject('/api/auth/session');
    expect(preflight.statusCode).toBe(204);
    expect(rejected.statusCode).toBe(403);
    expect(unauthorized.statusCode).toBe(401);
    expect(rejected.headers['cache-control']).toBe('no-store');
    expect(unauthorized.headers['cache-control']).toBe('no-store');
    expect(logs.join('')).not.toContain('private-');

    const entries = logs.map((line): unknown => JSON.parse(line));
    expect(entries).toHaveLength(3);

    for (const response of [preflight, rejected, unauthorized]) {
      const reqId = response.headers['x-request-id'];
      expect(reqId).toEqual(expect.any(String));
      expect(entries).toContainEqual(expect.objectContaining({
        reqId,
        statusCode: response.statusCode,
        level: response.statusCode === 204 ? 30 : 40,
        durationMs: expect.any(Number),
      }));
    }
  }));
