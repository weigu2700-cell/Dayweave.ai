import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFamilyResponseSchema } from '@dayweave/contracts';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { Database } from '../src/database/database.provider.js';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { type FamilyHttpFixture, withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '春日小屋', displayName: '小雨' };
const first = '2028-02-29';
const second = '2028-03-01';
const vote = { action: 'vote', date: first };
const close = { action: 'close' };

async function household({ app, owner, ownerId, otherId }: FamilyHttpFixture) {
  const { familyId } = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
  const invitations = app.get(FamilyInvitationsService);
  const base = `/api/families/${familyId}`;
  const polls = base + '/polls';
  const draft = { pollId: randomUUID(), title: '哪天去露营', dates: [first, second] };
  const open = { ...draft, counts: [0, 0], choice: null, closed: false, canClose: true, scheduled: false, canSchedule: false };

  async function join() {
    const { token } = await invitations.createInvitation(ownerId, familyId);
    return invitations.acceptInvitation(otherId, { token, displayName: '小满' });
  }

  return { familyId, base, polls, draft, open, url: polls + '/' + draft.pollId, join };
}

it('validates the ballot, isolates households and permits only identical retries by the author', () =>
  withFamilyHttp(async (fixture) => {
    const { app, owner, other } = fixture;
    const { polls, draft, open, url, join } = await household(fixture);
    expect((await app.inject({ method: 'GET', url: polls })).statusCode).toBe(401);
    expect((await other('GET', polls)).statusCode).toBe(404);
    expect((await other('POST', polls, draft)).statusCode).toBe(404);

    for (const invalid of [
      { title: '  ' }, { title: '山'.repeat(61) }, { pollId: 'bad' }, { dates: [first] },
      { dates: [first, first] }, { dates: [first, '2028-02-30'] }, { closed: true },
      { dates: [1, 2, 3, 4, 5, 6, 7].map((day) => `2028-03-0${day}`) },
    ]) {
      expect((await owner('POST', polls, { ...draft, ...invalid })).statusCode).toBe(400);
    }

    const saved = await owner('POST', polls, draft);
    expect(saved.statusCode).toBe(201);
    expect(saved.json()).toEqual(open);
    expect((await owner('POST', polls, draft)).json()).toEqual(open);
    expect((await owner('POST', polls, { ...draft, title: '其他' })).statusCode).toBe(409);
    const foreign = await household(fixture);
    expect((await owner('PATCH', foreign.polls + '/' + draft.pollId, vote)).statusCode).toBe(404);
    const guest = await join();
    expect((await other('POST', polls, draft)).statusCode).toBe(409);
    expect((await other('PATCH', url, close)).statusCode).toBe(403);
    expect((await owner('PATCH', url, { ...vote, memberId: guest.memberId })).statusCode).toBe(400);
    expect((await owner('PATCH', url, { ...vote, date: '2028-03-02' })).statusCode).toBe(400);
    expect((await owner('GET', polls)).json()).toEqual([open]);

    const proposal = { ...draft, pollId: randomUUID() };
    const proposalUrl = polls + '/' + proposal.pollId;
    expect((await other('POST', polls, proposal)).statusCode).toBe(201);
    expect((await other('PATCH', proposalUrl, close)).statusCode).toBe(200);
    expect((await other('PATCH', proposalUrl, close)).statusCode).toBe(409);
  }));

it('keeps choices private and counts one current vote per membership until close', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { base, polls, draft, open, url, join } = await household(fixture);
    const guest = await join();
    expect((await other('POST', polls, draft)).json()).toEqual(open);
    const cast = await other('PATCH', url, vote);
    expect(cast.statusCode).toBe(200);
    expect(cast.json()).toEqual({ ...open, counts: [1, 0], choice: first });
    expect((await owner('GET', polls)).json()).toEqual([{ ...open, counts: [1, 0] }]);
    expect((await other('PATCH', url, { ...vote, date: second })).json()).toEqual({
      ...open, counts: [0, 1], choice: second,
    });
    expect((await owner('PATCH', url, vote)).json()).toEqual({ ...open, counts: [1, 1], choice: first });

    const leave = (id: string) => other('POST', `${base}/members/${id}/leave`);
    expect((await leave(guest.memberId)).statusCode).toBe(204);
    expect((await other('PATCH', url, vote)).statusCode).toBe(404);
    expect((await owner('GET', polls)).json()).toEqual([{ ...open, counts: [1, 0], choice: first }]);
    const current = await join();
    expect((await other('GET', polls)).json()).toEqual([{ ...open, counts: [1, 0], canClose: false }]);
    expect((await other('PATCH', url, close)).statusCode).toBe(403);
    expect((await other('PATCH', url, vote)).statusCode).toBe(200);
    const result = { ...open, counts: [2, 0], closed: true, canClose: false, canSchedule: true, choice: first };
    const closed = await owner('PATCH', url, close);
    expect(closed.statusCode).toBe(200);
    expect(closed.json()).toEqual(result);
    expect((await other('PATCH', url, { ...vote, date: second })).statusCode).toBe(409);
    expect((await leave(current.memberId)).statusCode).toBe(204);
    expect((await owner('GET', polls)).json()).toEqual([result]);
  }));

it.each(['close', 'vote'])('rechecks the poll after waiting on a concurrent %s', (winner) =>
  withFamilyHttp(async (fixture) => {
    const { owner, other, db } = fixture;
    const { familyId, polls, draft, open, url, join } = await household(fixture);
    const guest = await join();
    expect((await owner('POST', polls, draft)).statusCode).toBe(201);
    const [reader] = (await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    )).rows;
    assert(reader);

    await withMigrationDatabase('test', async (writer) => {
      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL search_path TO ${sql.identifier(reader.name)}`);
        const update = winner === 'close'
          ? sql`closed = true`
          : sql`votes = jsonb_build_object(${guest.memberId}::text, ${first}::text)`;
        await tx.execute(sql`UPDATE family_polls SET ${update}
          WHERE family_id = ${familyId} AND poll_id = ${draft.pollId}`);
        const pending = winner === 'close' ? other('PATCH', url, vote) : owner('PATCH', url, close);

        await vi.waitFor(async () => {
          const waiting = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${reader.pid}))`);
          expect(waiting.rowCount).toBe(1);
        });

        return { pending };
      });

      expect((await pending).statusCode).toBe(winner === 'close' ? 409 : 200);
    });

    const counts = winner === 'close' ? [0, 0] : [1, 0];
    expect((await owner('GET', polls)).json()).toEqual([{ ...open, counts, closed: true, canClose: false, canSchedule: winner === 'vote' }]);
  }));

it('allows only a manager to schedule a closed winning date and never replaces a trashed task', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { polls, draft, url, join, base } = await household(fixture);
    const target = url + '/task';
    const plan = { date: first, time: '09:30', assigneeId: null };
    await owner('POST', polls, draft);
    expect((await other('POST', target, plan)).statusCode).toBe(404);
    await join();
    expect((await owner('POST', target, plan)).statusCode).toBe(409);
    await owner('PATCH', url, vote);
    await owner('PATCH', url, close);
    expect((await other('POST', target, plan)).statusCode).toBe(403);
    expect((await owner('POST', target, { ...plan, date: second })).statusCode).toBe(400);
    expect((await owner('POST', target, { ...plan, title: '冒名' })).statusCode).toBe(400);
    const saved = await owner('POST', target, plan);
    expect(saved.statusCode).toBe(201);
    expect(saved.json()).toMatchObject({ scheduled: true, canSchedule: false, counts: [1, 0] });
    const tasks = base + '/tasks';
    const [task] = (await other('GET', tasks)).json();
    expect(task).toMatchObject({ ...plan, title: draft.title, category: '出游' });
    const moved = await owner('PATCH', tasks + '/' + task.taskId + '/trash', { version: 1, trashed: true });
    expect(moved.statusCode).toBe(200);
    expect((await owner('POST', target, plan)).statusCode).toBe(409);
    expect((await owner('GET', polls)).json()).toEqual([saved.json()]);
    expect((await owner('GET', tasks)).json()).toEqual([]);
  }));

it('creates one shared task when owner and creator confirm different tied dates concurrently', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { polls, draft, url, join, base } = await household(fixture);
    await join();
    await other('POST', polls, draft);
    await owner('PATCH', url, vote);
    await other('PATCH', url, { ...vote, date: second });
    await other('PATCH', url, close);
    const plan = { date: first, time: null, assigneeId: null };
    // 默认夹具复用单连接，两个事务会交错在同一会话。这里按生产方式分配连接。
    const [schema] = (await fixture.db.execute<{ name: string }>(sql`SELECT current_schema() AS name`)).rows;
    assert(schema && /^family_test_[a-f0-9-]+$/.test(schema.name));
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, options: '-c search_path="' + schema.name + '"' });
    const database = fixture.app.get(Database);
    const connection = Object.getOwnPropertyDescriptor(database, 'db');
    assert(connection);
    Object.defineProperty(database, 'db', { value: drizzle({ client: pool }) });

    try {
      const results = await Promise.all([
        owner('POST', url + '/task', plan),
        other('POST', url + '/task', { ...plan, date: second }),
      ]);
      expect(results.map((response) => response.statusCode).sort((a, b) => a - b)).toEqual([201, 409]);
      const date = results[0].statusCode === 201 ? first : second;
      expect((await owner('GET', base + '/tasks')).json()).toEqual([expect.objectContaining({ ...plan, date })]);
    } finally {
      Object.defineProperty(database, 'db', connection);
      await pool.end();
    }
  }));

it('rejects an empty result and a departed assignee without consuming the winning date', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { polls, draft, url, join, base } = await household(fixture);
    const { memberId } = await join();
    const plan = { date: first, time: null, assigneeId: memberId };
    const empty = { ...draft, pollId: randomUUID() };
    const target = polls + '/' + empty.pollId;
    await owner('POST', polls, empty);
    await owner('PATCH', target, close);
    expect((await owner('POST', target + '/task', plan)).statusCode).toBe(400);
    await owner('POST', polls, draft);
    await owner('PATCH', url, vote);
    await owner('PATCH', url, close);
    await other('POST', base + '/members/' + memberId + '/leave');
    expect((await owner('POST', url + '/task', plan)).statusCode).toBe(404);
    expect((await owner('GET', base + '/tasks')).json()).toEqual([]);
    expect((await owner('POST', url + '/task', { ...plan, assigneeId: null })).statusCode).toBe(201);
  }));
