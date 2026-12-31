import { randomUUID } from 'node:crypto';
import { createFamilyResponseSchema } from '@dayweave/contracts';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const url = '/api/personal-plans';
const draft = { planId: randomUUID(), title: '单独练琴', date: '2028-02-29', time: '17:30' };
const target = url + '/' + draft.planId;

it('guards private routes, rejects forged inputs and returns no personal content in logs', () =>
  withFamilyHttp(async ({ app, owner, otherId, logs }) => {
    const anonymous = await app.inject({ method: 'GET', url });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.headers['cache-control']).toBe('no-store');
    expect((await app.inject({ method: 'POST', url, payload: draft })).statusCode).toBe(401);
    expect((await app.inject({ method: 'PATCH', url: target, payload: { completed: true } })).statusCode).toBe(401);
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
    expect(created.json()).toEqual({ ...draft, completed: false });
    expect((await owner('PATCH', target, { completed: true, userId: otherId })).statusCode).toBe(400);
    expect((await owner('PATCH', target, { completed: 'true' })).statusCode).toBe(400);
    expect((await owner('PATCH', url + '/invalid', { completed: true })).statusCode).toBe(400);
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
    expect((await owner('PATCH', target, { completed: true })).statusCode).toBe(404);
    const own = { ...draft, title: '自己的计划', date: null, time: null };
    expect((await owner('POST', url, own)).statusCode).toBe(201);
    const done = await other('PATCH', target, { completed: true });
    expect(done.statusCode).toBe(200);
    expect(done.json()).toEqual({ ...draft, completed: true });
    expect((await other('POST', url, draft)).json()).toEqual(done.json());
    expect((await other('POST', url, own)).statusCode).toBe(409);
    expect((await owner('GET', url)).json()).toEqual([{ ...own, completed: false }]);
    const left = await other('POST', '/api/families/' + familyId + '/members/' + memberId + '/leave');
    expect(left.statusCode).toBe(204);
    expect((await other('GET', url)).json()).toEqual([done.json()]);
    expect((await other('PATCH', target, { completed: false })).json()).toEqual(saved.json());
  }));
