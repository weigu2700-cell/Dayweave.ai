import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFamilyResponseSchema, familyMemberSummarySchema } from '@dayweave/contracts';
import { planSharing } from '@dayweave/contracts/personal-plans';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { users } from '../src/database/schema/families.js';
import { client as familyClient, type FamilyHttpFixture, withFamilyHttp } from './fixtures/family-http.js';

const url = '/api/plan-shares';
const plans = '/api/personal-plans';
const draft = { planId: randomUUID(), title: '私密计划', date: '2028-02-29', time: '17:30' };
const target = plans + '/' + draft.planId;
const home = { name: '小屋', displayName: '小雨' };
const source = { familyName: home.name, senderName: home.displayName };
const details = { mode: 'details', title: true, schedule: false, completed: false };

async function setup({ app, owner, ownerId, otherId }: FamilyHttpFixture) {
  const house = await owner('POST', '/api/families', home);
  const { familyId, memberId: senderId } = createFamilyResponseSchema.parse(house.json());
  const invitations = app.get(FamilyInvitationsService);

  async function join() {
    const { token } = await invitations.createInvitation(ownerId, familyId);
    return invitations.acceptInvitation(otherId, { token, displayName: '小满' });
  }

  const { memberId: recipientId } = await join();
  expect((await owner('POST', plans, draft)).statusCode).toBe(201);
  const request = { planId: draft.planId, version: 1, senderId, recipientId, scope: { mode: 'busy' } };
  return { familyId, request, join };
}

it('requires a session, ownership, two distinct active accounts in one family and a valid scope', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other, app, logs } = fixture;
    const { familyId, request } = await setup(fixture);
    const { senderId, recipientId } = request;
    const child = await owner('POST', '/api/families/' + familyId + '/members', { displayName: '孩子' });
    const unlinked = familyMemberSummarySchema.parse(child.json());
    const foreign = createFamilyResponseSchema.parse((await other('POST', '/api/families', home)).json());
    expect((await app.inject({ url })).statusCode).toBe(401);
    expect((await app.inject({ method: 'PATCH', url, payload: request })).statusCode).toBe(401);
    expect((await app.inject({ method: 'PATCH', url, payload: {} })).statusCode).toBe(401);
    const list = await owner('GET', url);
    expect(list.headers['cache-control']).toBe('no-store');
    expect(list.json().people).toEqual([{ ...source, familyId, senderId, recipientId, recipientName: '小满' }]);

    for (const invalid of [
      { prototype: 'unexpected' },
      { version: 0 }, { userId: fixture.otherId }, { scope: { mode: 'busy', title: true } },
      { scope: { ...details, title: false } }, { scope: { mode: 'details', title: true } },
    ]) {
      expect((await owner('PATCH', url, { ...request, ...invalid })).statusCode).toBe(400);
    }

    for (const invalid of [
      { recipientId: senderId }, { recipientId: foreign.memberId }, { recipientId: unlinked.memberId },
      { senderId: recipientId, recipientId: senderId },
    ]) {
      expect((await owner('PATCH', url, { ...request, ...invalid })).statusCode).toBe(404);
    }

    expect((await other('PATCH', url, { ...request, senderId: recipientId, recipientId: senderId })).statusCode).toBe(404);
    expect((await other('GET', url)).json().received).toEqual([]);
    const undated = { ...draft, planId: randomUUID(), date: null, time: null };
    expect((await owner('POST', plans, undated)).statusCode).toBe(201);
    expect((await owner('PATCH', url, { ...request, planId: undated.planId })).statusCode).toBe(400);
    const reqId = list.headers['x-request-id'];
    expect(reqId).toEqual(expect.any(String));
    expect(logs.map((line): unknown => JSON.parse(line))).toContainEqual(
      expect.objectContaining({ reqId, level: 30, route: url, statusCode: 200 }),
    );
    expect(logs.join('')).not.toContain(draft.title);
    expect(logs.join('')).not.toContain(draft.planId);
  }));

it('projects only selected live fields, replaces grants and rejects stale revocation', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { request } = await setup(fixture);
    const { recipientId } = request;
    const saved = await owner('PATCH', url, request);
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual({ ...draft, completed: false, trashedAt: null, version: 2 });
    const grants = [{ recipientId, scope: request.scope }];
    expect((await owner('GET', url)).json().plans).toEqual([{ ...saved.json(), grants }]);
    const busy = { ...source, mode: 'busy', date: draft.date, time: draft.time };
    expect((await other('GET', url)).json().received).toEqual([busy]);
    expect((await other('GET', url)).json().plans).toEqual([]);
    expect((await owner('PATCH', url, { ...request, scope: null })).statusCode).toBe(409);
    expect((await owner('PATCH', url, { ...request, version: 2, scope: details })).statusCode).toBe(200);
    const edit = { title: '新的安排', date: '2028-03-01', time: '08:00' };
    expect((await owner('PATCH', target, { ...edit, version: 3 })).statusCode).toBe(200);
    expect((await other('GET', url)).json().received).toEqual([{ ...source, mode: 'details', title: edit.title }]);
    const scope = { ...details, title: false, schedule: true, completed: true };
    expect((await owner('PATCH', url, { ...request, version: 4, scope })).statusCode).toBe(200);
    expect((await owner('PATCH', target, { version: 5, completed: true })).statusCode).toBe(200);
    const selected = { ...source, mode: 'details', date: edit.date, time: edit.time, completed: true };
    expect((await other('GET', url)).json().received).toEqual([selected]);
    expect((await owner('PATCH', url, { ...request, version: 6, scope: null })).statusCode).toBe(200);
    expect((await other('GET', url)).json().received).toEqual([]);
    expect((await owner('GET', url)).json().plans[0].grants).toEqual([]);
  }));

it('permanently cancels busy access on clearing time and all remaining access on trashing', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { request } = await setup(fixture);
    expect((await owner('PATCH', url, request)).statusCode).toBe(200);
    const edit = { title: draft.title, date: draft.date, time: null };
    expect((await owner('PATCH', target, { ...edit, version: 2 })).statusCode).toBe(200);
    expect((await other('GET', url)).json().received).toEqual([]);
    expect((await owner('PATCH', url, { ...request, version: 3 })).statusCode).toBe(400);
    expect((await owner('PATCH', target, { ...edit, time: draft.time, version: 3 })).statusCode).toBe(200);
    expect((await other('GET', url)).json().received).toEqual([]);
    expect((await owner('PATCH', url, { ...request, version: 4, scope: details })).statusCode).toBe(200);
    expect((await owner('PATCH', target, { version: 5, trashed: true })).statusCode).toBe(200);
    expect((await other('GET', url)).json().received).toEqual([]);
    expect((await owner('GET', url)).json().plans).toEqual([]);
    expect((await owner('PATCH', url, { ...request, version: 6 })).statusCode).toBe(404);
    expect((await owner('PATCH', target, { version: 6, trashed: false })).statusCode).toBe(200);
    expect((await other('GET', url)).json().received).toEqual([]);
    expect((await owner('GET', url)).json().plans[0].grants).toEqual([]);
  }));

it('does not revive either direction after leaving and rejoining, including identical private IDs', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { familyId, request, join } = await setup(fixture);
    const { senderId, recipientId } = request;
    expect((await other('POST', plans, { ...draft, title: '另一个计划' })).statusCode).toBe(201);
    const reverse = { ...request, senderId: recipientId, recipientId: senderId, scope: details };
    expect((await owner('PATCH', url, request)).statusCode).toBe(200);
    expect((await other('PATCH', url, reverse)).statusCode).toBe(200);
    expect((await owner('GET', url)).json().received).toEqual([
      { familyName: home.name, senderName: '小满', mode: 'details', title: '另一个计划' },
    ]);
    const leave = '/api/families/' + familyId + '/members/' + recipientId + '/leave';
    expect((await other('POST', leave)).statusCode).toBe(204);
    expect((await other('GET', url)).json().received).toEqual([]);
    expect((await owner('GET', url)).json().received).toEqual([]);
    const joined = await join();
    expect(joined.memberId).not.toBe(recipientId);
    expect((await owner('PATCH', url, { ...request, version: 2 })).statusCode).toBe(404);
    expect((await other('PATCH', url, { ...reverse, version: 2 })).statusCode).toBe(404);

    for (const client of [owner, other]) {
      const view = (await client('GET', url)).json();
      expect(view.received).toEqual([]);
      expect(view.plans[0].grants).toEqual([]);
    }
  }));

it('rechecks the plan version after waiting on a concurrent edit before granting access', () =>
  withFamilyHttp(async (fixture) => {
    const { db, owner, other } = fixture;
    const { request } = await setup(fixture);
    const [reader] = (await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    )).rows;
    assert(reader);

    await withMigrationDatabase('test', async (writer) => {
      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL search_path TO ${sql.identifier(reader.name)}`);
        await tx.execute(sql`UPDATE personal_plans SET version = version + 1`);
        const pending = owner('PATCH', url, request);

        await vi.waitFor(async () => {
          const blocked = await tx.execute(sql`SELECT 1 WHERE pg_backend_pid() = ANY(pg_blocking_pids(${reader.pid}))`);
          expect(blocked.rowCount).toBe(1);
        });

        return { pending };
      });

      expect((await pending).statusCode).toBe(409);
    });

    expect((await other('GET', url)).json().received).toEqual([]);
    expect((await owner('GET', url)).json().plans[0].grants).toEqual([]);
  }));

it('keeps a share between two members invisible even to their family owner', () =>
  withFamilyHttp(async (fixture) => {
    const { app, db, owner, ownerId, other } = fixture;
    const { familyId, request } = await setup(fixture);
    const [third] = await db.insert(users).values({}).returning();
    assert(third);
    const invitations = app.get(FamilyInvitationsService);
    const { token } = await invitations.createInvitation(ownerId, familyId);
    const { memberId } = await invitations.acceptInvitation(third.id, { token, displayName: '小雪' });
    const recipient = await familyClient(app, third.id);
    expect((await other('POST', plans, draft)).statusCode).toBe(201);
    const grant = { ...request, senderId: request.recipientId, recipientId: memberId, scope: details };
    expect((await other('PATCH', url, { ...grant, scope: request.scope })).statusCode).toBe(200);
    expect((await owner('GET', url)).json().received).toEqual([]);
    expect((await other('PATCH', url, { ...grant, version: 2 })).statusCode).toBe(200);
    const view = (await recipient('GET', url)).json();
    expect(view.received).toEqual([{ familyName: home.name, senderName: '小满', mode: 'details', title: draft.title }]);
    const unrelated = (await owner('GET', url)).json();
    expect(unrelated.received).toEqual([]);
    expect(unrelated.plans[0].grants).toEqual([]);
    expect((await owner('PATCH', url, { ...grant, scope: null })).statusCode).toBe(404);
    const second = { ...grant, recipientId: request.senderId, scope: request.scope, version: 3 };
    expect((await other('PATCH', url, second)).statusCode).toBe(200);
    expect((await owner('GET', url)).json().received).toHaveLength(1);
    expect((await other('PATCH', url, { ...second, version: 4, scope: null })).statusCode).toBe(200);
    expect((await owner('GET', url)).json().received).toEqual([]);
    expect((await recipient('GET', url)).json().received).toEqual(view.received);
    expect(planSharing.safeParse(view).success).toBe(true);
  }));

it('rejects empty details, incomplete schedules and private fields in a shared view', () => {
  for (const fields of [{}, { time: '12:00' }, { date: null }, { date: null, time: '12:00' }, draft]) {
    const received = [{ ...source, mode: 'details', ...fields }];
    expect(planSharing.safeParse({ plans: [], people: [], received }).success).toBe(false);
  }
});
