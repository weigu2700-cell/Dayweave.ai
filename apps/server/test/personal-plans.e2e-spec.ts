import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { createFamilyResponseSchema } from '@dayweave/contracts';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const url = '/api/personal-plans';
const draft = { planId: randomUUID(), title: '单独练琴', date: '2028-02-29', time: '17:30' };
const target = url + '/' + draft.planId;
const trash = url + '/trash';
const initial = { completed: false, version: 1, trashedAt: null };

it('guards private routes, rejects forged inputs and returns no personal content in logs', () =>
  withFamilyHttp(async ({ app, owner, otherId, logs }) => {
    const anonymous = await app.inject({ method: 'GET', url });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.headers['cache-control']).toBe('no-store');
    expect((await app.inject({ method: 'POST', url, payload: draft })).statusCode).toBe(401);
    expect((await app.inject({ method: 'PATCH', url: target, payload: { version: 1, completed: true } })).statusCode).toBe(401);
    const blocked = await app.inject({ method: 'GET', url, headers: { origin: 'https://outside.example' } });
    expect(blocked.statusCode).toBe(403);

    for (const invalid of [
      { userId: otherId }, { familyId: randomUUID() }, { completed: true }, { title: ' ' },
      { title: '长'.repeat(101) }, { date: null }, { date: '2027-02-29' }, { time: '24:00' }, { planId: 'abc' },
    ]) {
      expect((await owner('POST', url, { ...draft, ...invalid })).statusCode).toBe(400);
    }

    expect((await owner('GET', url)).json()).toEqual([]);
    const created = await owner('POST', url, draft);
    expect(created.statusCode).toBe(201);
    expect(created.headers['cache-control']).toBe('no-store');
    expect(created.json()).toEqual({ ...draft, ...initial });
    expect((await owner('PATCH', target, { version: 1, completed: true, userId: otherId })).statusCode).toBe(400);
    expect((await owner('PATCH', target, { version: 1, completed: 'true' })).statusCode).toBe(400);
    expect((await owner('PATCH', url + '/invalid', { version: 1, completed: true })).statusCode).toBe(400);
    const entries = logs.map((line): unknown => JSON.parse(line));

    for (const [response, level] of [[anonymous, 40], [blocked, 40], [created, 30]] as const) {
      const reqId = response.headers['x-request-id'];
      expect(reqId).toEqual(expect.any(String));
      expect(entries).toContainEqual(expect.objectContaining({ reqId, level, route: url, statusCode: response.statusCode }));
    }

    expect(logs.join('')).not.toContain(draft.title);
    expect(logs.join('')).not.toContain(draft.planId);
  }));

it('keeps private plans through joining and leaving, even when the family owner uses the same ID', () =>
  withFamilyHttp(async ({ app, owner, other, ownerId, otherId }) => {
    const saved = await other('POST', url, draft);
    expect(saved.statusCode).toBe(201);
    const home = await owner('POST', '/api/families', { name: '小屋', displayName: '小雨' });
    const { familyId } = createFamilyResponseSchema.parse(home.json());
    const invitations = app.get(FamilyInvitationsService);
    const { token } = await invitations.createInvitation(ownerId, familyId);
    const { memberId } = await invitations.acceptInvitation(otherId, { token, displayName: '小满' });
    expect((await owner('GET', url)).json()).toEqual([]);
    expect((await owner('GET', '/api/families/' + familyId + '/tasks')).json()).toEqual([]);
    expect((await owner('PATCH', target, { version: 1, completed: true })).statusCode).toBe(404);
    const own = { ...draft, title: '自己的计划', date: null, time: null };
    expect((await owner('POST', url, own)).statusCode).toBe(201);
    const done = await other('PATCH', target, { version: 1, completed: true });
    expect(done.statusCode).toBe(200);
    expect(done.json()).toEqual({ ...draft, completed: true, version: 2, trashedAt: null });
    expect((await other('POST', url, draft)).json()).toEqual(done.json());
    expect((await other('POST', url, own)).statusCode).toBe(409);
    expect((await owner('GET', url)).json()).toEqual([{ ...own, ...initial }]);
    const left = await other('POST', '/api/families/' + familyId + '/members/' + memberId + '/leave');
    expect(left.statusCode).toBe(204);
    expect((await other('GET', url)).json()).toEqual([done.json()]);
    const reopened = await other('PATCH', target, { version: 2, completed: false });
    expect(reopened.json()).toEqual({ ...draft, ...initial, version: 3 });
  }));

it('checks owner and version, retaining the original creation identity across edits', () =>
  withFamilyHttp(async ({ owner, other }) => {
    await owner('POST', url, draft);
    const edit = { version: 1, title: '改期', date: null, time: null };

    for (const invalid of [
      { completed: true }, { ...edit, version: 0 }, { ...edit, time: '07:30' },
      { ...edit, title: ' ' }, { ...edit, trashed: true }, { ...edit, completed: true },
    ]) {
      expect((await owner('PATCH', target, invalid)).statusCode).toBe(400);
    }

    expect((await other('PATCH', target, edit)).statusCode).toBe(404);
    expect((await other('PATCH', target, { version: 1, trashed: true })).statusCode).toBe(404);
    const response = await owner('PATCH', target, edit);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ...draft, ...initial, ...edit, version: 2 });

    for (const stale of [edit, { version: 1, completed: true }, { version: 1, trashed: true }]) {
      expect((await owner('PATCH', target, stale)).statusCode).toBe(409);
    }

    expect((await owner('POST', url, draft)).json()).toEqual(response.json());
    expect((await owner('POST', url, { ...draft, title: edit.title, date: null, time: null })).statusCode).toBe(409);
    expect((await owner('GET', url)).json()).toEqual([response.json()]);
  }));

it('restores once with completion intact and denies expired or foreign trash', () =>
  withFamilyHttp(async ({ app, db, owner, other }) => {
    expect((await app.inject({ url: trash })).statusCode).toBe(401);
    await owner('POST', url, draft);
    await owner('PATCH', target, { version: 1, completed: true });
    const removed = await owner('PATCH', target, { version: 2, trashed: true });
    expect(removed.statusCode).toBe(200);
    expect(removed.json()).toEqual({ ...draft, version: 3, completed: true, trashedAt: expect.any(String) });
    expect((await owner('GET', url)).json()).toEqual([]);
    const list = await owner('GET', trash);
    expect(list.headers['cache-control']).toBe('no-store');
    expect(list.json()).toEqual([{ ...removed.json(), remainingMs: expect.any(Number) }]);
    expect(list.json()[0].remainingMs).toBeGreaterThan(29 * 86400000);
    expect((await other('GET', trash)).json()).toEqual([]);
    const restore = { version: 3, trashed: false };
    expect((await other('PATCH', target, restore)).statusCode).toBe(404);
    expect((await owner('PATCH', target, { version: 3, completed: false })).statusCode).toBe(409);
    expect((await owner('POST', url, draft)).statusCode).toBe(409);
    expect((await owner('PATCH', target, restore)).statusCode).toBe(200);
    expect((await owner('PATCH', target, restore)).statusCode).toBe(409);
    expect((await owner('GET', trash)).json()).toEqual([]);
    expect((await owner('GET', url)).json()).toEqual([{ ...draft, completed: true, version: 4, trashedAt: null }]);
    expect((await owner('PATCH', target, { version: 4, trashed: true })).statusCode).toBe(200);
    const [reader] = (await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    )).rows;
    assert(reader);

    // 独立连接仅持锁，等待恢复期限自然经过。取锁后不能沿用事务开始时间。
    await withMigrationDatabase('test', async (writer) => {
      await db.execute(sql`UPDATE personal_plans SET trashed_at = clock_timestamp() - interval '720 hours' + interval '2 seconds'`);

      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL search_path TO ${sql.identifier(reader.name)}`);
        await tx.execute(sql`SELECT version FROM personal_plans FOR UPDATE`);
        const pending = owner('PATCH', target, { version: 5, trashed: false });

        await vi.waitFor(async () => {
          const blocked = await tx.execute(sql`SELECT 1 WHERE pg_backend_pid() = ANY(pg_blocking_pids(${reader.pid}))`);
          expect(blocked.rowCount).toBe(1);
        });

        const remaining = sql`extract(epoch from (trashed_at + interval '720 hours' - clock_timestamp()))`;
        const result = await tx.execute(sql`SELECT 1 FROM personal_plans WHERE ${remaining} > 0`);
        expect(result.rowCount).toBe(1);
        await tx.execute(sql`SELECT pg_sleep(greatest(0, ${remaining})) FROM personal_plans`);
        return { pending };
      });

      expect((await pending).statusCode).toBe(404);
      const unchanged = await db.execute(sql`SELECT version FROM personal_plans WHERE trashed_at IS NOT NULL`);
      expect(unchanged.rows).toEqual([{ version: 5 }]);
    });

    expect((await owner('GET', trash)).json()).toEqual([]);
    expect((await owner('POST', url, draft)).statusCode).toBe(409);
    expect((await owner('GET', url)).json()).toEqual([]);
  }));
