import assert from 'node:assert/strict';
import { profileSchema, type ProfileUpdate } from '@dayweave/contracts/auth';
import { eq } from 'drizzle-orm';
import { users } from '../src/database/schema/families.js';
import { SessionsService } from '../src/modules/sessions/sessions.service.js';
import { withLocalAuth } from './fixtures/local-auth.js';

const url = '/api/auth/profile';
const defaults: ProfileUpdate = {
  nickname: '',
  avatarColor: 'indigo',
  theme: 'system',
  accent: 'indigo',
  language: null,
  calendarView: 'week',
  reduceMotion: false,
  version: 1,
};

it('updates only the authenticated profile and rejects concurrent stale edits', () =>
  withLocalAuth(async ({ app, db, logs }) => {
    const [a, b] = await db
      .insert(users)
      .values([{ email: 'a@example.test' }, { email: 'b@example.test' }])
      .returning();
    assert(a && b);
    const bearer = async (id: typeof a.id) => ({
      authorization: `Bearer ${(await app.get(SessionsService).issue(id)).token}`,
    });
    const headers = await bearer(a.id);
    const other = await bearer(b.id);
    const initial = await app.inject({ url, headers });
    expect(initial.headers['cache-control']).toBe('no-store');
    expect(profileSchema.parse(initial.json())).toEqual({
      ...defaults,
      email: a.email,
    });
    const payload = {
      ...defaults,
      nickname: '  早起的鱼  ',
      avatarColor: 'teal',
      theme: 'dark',
      accent: 'rose',
      language: 'auto',
      calendarView: 'members',
      reduceMotion: true,
    };
    const patch = () =>
      app.inject({
        url: `${url}?userId=${b.id}`,
        method: 'PATCH',
        headers,
        payload,
      });
    const results = await Promise.all([patch(), patch()]);
    expect(results.map((r) => r.statusCode).sort((a, b) => a - b)).toEqual([200, 409]);
    const expected = {
      ...payload,
      nickname: '早起的鱼',
      email: a.email,
      version: 2,
    };
    expect(results.find((r) => r.statusCode === 200)?.json()).toEqual(expected);
    expect((await app.inject({ url, headers: await bearer(a.id) })).json()).toEqual(expected);
    expect((await app.inject({ url, headers: other })).json()).toEqual({
      ...defaults,
      email: b.email,
    });
    expect(logs.join('')).not.toContain(expected.nickname);
  }));

it('requires a session, rejects identity fields and validates preference values', () =>
  withLocalAuth(async ({ app, db }) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    const { token } = await app.get(SessionsService).issue(user.id);
    const headers = { authorization: `Bearer ${token}` };
    expect((await app.inject({ url })).statusCode).toBe(401);
    expect((await app.inject({ url, method: 'PATCH', payload: defaults })).statusCode).toBe(401);

    for (const invalid of [
      { userId: user.id },
      { email: 'x@example.test' },
      { nickname: '鱼'.repeat(51) },
      { nickname: null },
      { theme: '' },
      { language: '' },
      { nickname: 'a\0b' },
      { theme: 'custom' },
      { version: 0 },
      { language: 'fr' },
      { reduceMotion: 'true' },
      { calendarView: 'month' },
      { accent: 'blue' },
    ]) {
      const result = await app.inject({
        url,
        method: 'PATCH',
        headers,
        payload: { ...defaults, ...invalid },
      });
      expect(result.statusCode).toBe(400);
    }

    const preflight = await app.inject({
      url,
      method: 'OPTIONS',
      headers: {
        origin: 'http://localhost:3000',
        'access-control-request-method': 'PATCH',
        'access-control-request-headers': 'authorization,content-type',
      },
    });
    expect(preflight.headers['access-control-allow-methods']).toContain('PATCH');
    expect(preflight.headers['access-control-allow-headers']).toMatch(/authorization/i);
  }));

it('preserves legacy and null nicknames on theme changes and allows clearing', () =>
  withLocalAuth(async ({ app, db }) => {
    for (const nickname of [null, ` ${'🐟'.repeat(48)} `]) {
      const [user] = await db.insert(users).values({ nickname }).returning();
      assert(user);
      const { token } = await app.get(SessionsService).issue(user.id);
      const headers = { authorization: `Bearer ${token}` };
      const current = (await app.inject({ url, headers })).json();
      expect(current.nickname).toBe(nickname ?? '');
      const payload = {
        ...defaults,
        nickname: current.nickname,
        theme: 'dark',
      };
      const saved = await app.inject({
        url,
        method: 'PATCH',
        headers,
        payload,
      });
      expect(saved.statusCode).toBe(200);
      expect(saved.json().nickname).toBe(nickname ?? '');
      const [stored] = await db
        .select({ nickname: users.nickname })
        .from(users)
        .where(eq(users.id, user.id));
      expect(stored?.nickname).toBe(nickname);
      const cleared = await app.inject({
        url,
        method: 'PATCH',
        headers,
        payload: { ...payload, nickname: '', version: 2 },
      });
      expect(cleared.statusCode).toBe(200);
      expect(cleared.json().nickname).toBe('');
    }
  }));
