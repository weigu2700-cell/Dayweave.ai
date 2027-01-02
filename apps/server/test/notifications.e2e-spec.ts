import { sql } from 'drizzle-orm';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFamilyResponseSchema, familyTaskSchema } from '@dayweave/contracts';
import { notificationPageSchema, notificationReadSchema } from '@dayweave/contracts/notifications';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { client, type FamilyHttpFixture, withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '春日小屋', displayName: '小雨' };
const empty = { items: [], unreadCount: 0, nextCursor: null };

async function setup({ app, owner, ownerId, other, otherId }: FamilyHttpFixture) {
  const { familyId, memberId } = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
  const base = '/api/families/' + familyId;
  const inbox = base + '/notifications';
  const invitations = app.get(FamilyInvitationsService);

  async function join() {
    const { token } = await invitations.createInvitation(ownerId, familyId);
    return invitations.acceptInvitation(otherId, { token, displayName: '小满' });
  }

  const { memberId: recipientId } = await join();
  const request = { action: 'request', recipientId, version: 1 };

  async function send(title: string) {
    const task = familyTaskSchema.parse((await owner('POST', base + '/tasks', {
      title, date: '2028-02-29', time: '17:30', category: '孩子', assigneeId: memberId,
      steps: ['带水杯'], submissionId: randomUUID(),
    })).json());
    const path = base + '/tasks/' + task.taskId;
    const url = path + '/handoff';
    expect((await owner('PATCH', url, request)).statusCode).toBe(200);
    return { task, path, url };
  }

  async function list(account = other, query = '') {
    const result = await account('GET', inbox + query);
    expect(result.statusCode).toBe(200);
    expect(result.headers['cache-control']).toContain('no-store');
    return notificationPageSchema.parse(result.json());
  }

  const expanded = (account = other) => list(account, '?include=assignments');
  return { base, inbox, request, join, send, list, memberId, expanded };
}

it('keeps reissued requests distinct and closes only the matching handoff', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { request, send, list } = await setup(fixture);
    const { url, task } = await send('接孩子');
    expect((await owner('PATCH', url, request)).statusCode).toBe(409);
    expect(await list(owner)).toEqual(empty);
    expect(await list()).toMatchObject({ unreadCount: 1, items: [{
      kind: 'request', status: 'pending', actorName: '小雨', title: task.title, taskId: task.taskId, requestVersion: 2,
    }] });
    expect((await other('PATCH', url, { action: 'reject', version: 2 })).statusCode).toBe(200);
    expect(await list(other, '?filter=unread')).toEqual(empty);
    expect((await owner('PATCH', url, { ...request, version: 3 })).statusCode).toBe(200);
    expect((await other('PATCH', url, { action: 'accept', version: 2 })).statusCode).toBe(409);
    expect(await list()).toMatchObject({ unreadCount: 1, items: [
      { status: 'pending', requestVersion: 4 }, { status: 'rejected', requestVersion: 2 },
    ] });
    expect((await other('PATCH', url, { action: 'accept', version: 4 })).statusCode).toBe(200);
    expect(await list()).toMatchObject({ unreadCount: 0, items: [{ status: 'accepted' }, { status: 'rejected' }] });
    expect(await list(owner)).toMatchObject({ unreadCount: 2, items: [
      { kind: 'accepted', actorName: '小满' }, { kind: 'rejected', actorName: '小满' },
    ] });
  }));

it('paginates independently of unread count and shares the first read time across sessions', () =>
  withFamilyHttp(async (fixture) => {
    const { app, other, otherId } = fixture;
    const { inbox, send, list } = await setup(fixture);
    await send('接孩子');
    await send('带水杯');
    const { items: [item], unreadCount, nextCursor } = await list(other, '?limit=1');
    assert(item && nextCursor);
    expect(item.title).toBe('带水杯');
    expect(unreadCount).toBe(2);
    const read = inbox + '/' + item.id + '/read';
    const second = await client(app, otherId);
    const first = notificationReadSchema.parse((await other('PATCH', read)).json());
    expect(first.id).toBe(item.id);
    expect(notificationReadSchema.parse((await second('PATCH', read)).json())).toEqual(first);
    expect(await list(second, '?filter=unread')).toMatchObject({ unreadCount: 1, items: [{ title: '接孩子' }] });
    await send('取快递');
    expect(await list(other, '?limit=1&cursor=' + encodeURIComponent(nextCursor))).toMatchObject({
      unreadCount: 2, items: [{ title: '接孩子' }], nextCursor: null,
    });

    for (const query of ['?filter=other', '?limit=51', '?cursor=broken', '?cursor=0000-01-01T00:00:00.000Z_' + randomUUID()]) {
      expect((await other('GET', inbox + query)).statusCode).toBe(400);
    }
  }));

it('isolates recipients, households and former memberships even after rejoining', () =>
  withFamilyHttp(async (fixture) => {
    const { app, owner, other } = fixture;
    const { inbox, base, request, join, send, list } = await setup(fixture);
    await send('接孩子');
    const [item] = (await list()).items;
    assert(item);
    const read = inbox + '/' + item.id + '/read';
    expect((await app.inject({ method: 'GET', url: inbox })).statusCode).toBe(401);
    expect((await owner('PATCH', read)).statusCode).toBe(404);
    const foreign = createFamilyResponseSchema.parse((await other('POST', '/api/families', home)).json());
    expect((await other('PATCH', '/api/families/' + foreign.familyId + '/notifications/' + item.id + '/read')).statusCode).toBe(404);
    expect((await owner('DELETE', base + '/members/' + request.recipientId)).statusCode).toBe(204);
    expect((await other('GET', inbox)).statusCode).toBe(404);
    expect((await other('PATCH', read)).statusCode).toBe(404);
    expect((await join()).memberId).not.toBe(request.recipientId);
    expect(await list()).toEqual(empty);
    expect((await other('PATCH', read)).statusCode).toBe(404);
  }));

it('keeps checklist updates pending but withdraws or invalidates inaccessible requests', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { inbox, list, send } = await setup(fixture);
    const { path, task, url } = await send('接孩子');
    const step = task.steps?.[0];
    assert(step);
    expect((await other('PATCH', path + '/steps/' + step.stepId, { done: true })).statusCode).toBe(200);
    expect((await list()).unreadCount).toBe(1);
    expect((await owner('PATCH', url, { action: 'withdraw', version: 2 })).statusCode).toBe(200);
    expect(await list()).toMatchObject({ unreadCount: 0, items: [{ status: 'withdrawn' }] });
    const next = await send('取快递');
    const [item] = (await list()).items;
    assert(item);
    expect((await owner('PATCH', next.path, { version: 2, date: task.date, time: '18:00' })).statusCode).toBe(200);
    expect(await list()).toMatchObject({ unreadCount: 0, items: [{ status: 'invalid' }, { status: 'withdrawn' }] });
    expect((await owner('PATCH', next.path + '/trash', { version: 3, trashed: true })).statusCode).toBe(200);
    expect((await other('PATCH', inbox + '/' + item.id + '/read')).statusCode).toBe(404);
    expect((await list()).items.map((row) => row.title)).toEqual(['接孩子']);
  }));

it('publishes only the committed outcome when acceptance races withdrawal', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { send, list } = await setup(fixture);
    const { url } = await send('接孩子');
    const [accept, withdraw] = await Promise.all([
      other('PATCH', url, { action: 'accept', version: 2 }),
      owner('PATCH', url, { action: 'withdraw', version: 2 }),
    ]);
    expect([accept.statusCode, withdraw.statusCode].sort((a, b) => a - b)).toEqual([200, 409]);
    const accepted = accept.statusCode === 200;
    expect(await list()).toMatchObject({ unreadCount: 0, items: [{ status: accepted ? 'accepted' : 'withdrawn' }] });
    expect(await list(owner)).toMatchObject(accepted ? { unreadCount: 1, items: [{ kind: 'accepted' }] } : empty);
  }));

it('rolls back a handoff if its notification cannot be inserted', () =>
  withFamilyHttp(async (fixture) => {
    const { db, owner, other } = fixture;
    const { send, list, base } = await setup(fixture);
    const { url } = await send('接孩子');
    await db.execute(sql`alter table family_notifications add constraint reject_result check (kind = 'request')`);
    expect((await other('PATCH', url, { action: 'accept', version: 2 })).statusCode).toBe(500);
    expect((await owner('GET', base + '/tasks')).json()).toMatchObject([{ version: 2 }]);
    expect(await list()).toMatchObject({ unreadCount: 1, items: [{ status: 'pending' }] });
    expect(await list(owner)).toEqual(empty);
  }));

it('notifies an assignee on creation but not the actor or a replayed submission', () =>
  withFamilyHttp(async (fixture) => {
    const { owner } = fixture;
    const { base, expanded: list, request, memberId } = await setup(fixture);
    const body = {
      title: '接孩子', date: '2028-02-29', time: '17:30', endTime: '18:00',
      category: '孩子', assigneeId: request.recipientId, submissionId: randomUUID(),
    };
    const task = familyTaskSchema.parse((await owner('POST', base + '/tasks', body)).json());
    expect(await list()).toMatchObject({ unreadCount: 1, items: [{
      kind: 'assigned', status: 'assigned', responsible: true, title: '接孩子', taskId: task.taskId,
      date: '2028-02-29', time: '17:30', endTime: '18:00',
    }] });
    expect(familyTaskSchema.parse((await owner('POST', base + '/tasks', body)).json()).taskId).toBe(task.taskId);
    expect((await list()).unreadCount).toBe(1);
    const mine = await owner('POST', base + '/tasks', { ...body, assigneeId: memberId, submissionId: randomUUID() });
    expect(mine.statusCode).toBe(201);
    expect(await list(owner)).toEqual(empty);
  }));

it('notifies the previous and next assignee across reassignment and unbinding', () =>
  withFamilyHttp(async (fixture) => {
    const { owner } = fixture;
    const { base, expanded: list, request, memberId } = await setup(fixture);
    const task = familyTaskSchema.parse((await owner('POST', base + '/tasks', {
      title: '接孩子', date: '2028-02-29', time: '17:30', endTime: '18:00',
      category: '孩子', assigneeId: request.recipientId,
    })).json());
    const url = base + '/tasks/' + task.taskId + '/assignee';
    const self = familyTaskSchema.parse((await owner('PATCH', url, { version: 1, assigneeId: memberId })).json());
    expect(await list()).toMatchObject({ items: [{
      kind: 'unassigned', status: 'unassigned', responsible: false, date: '2028-02-29', time: '17:30', endTime: '18:00',
    }, { kind: 'assigned', responsible: false }] });
    const back = familyTaskSchema.parse((await owner('PATCH', url, { version: self.version, assigneeId: request.recipientId })).json());
    expect((await list()).items.filter(({ kind }) => kind === 'assigned')).toHaveLength(2);
    const none = familyTaskSchema.parse((await owner('PATCH', url, { version: back.version, assigneeId: null })).json());
    expect((await list()).items.filter(({ kind, requestVersion }) => kind === 'unassigned' && requestVersion === none.version))
      .toHaveLength(1);
  }));

it('notifies a reschedule once while ignoring unchanged, stale, self and handoff edits', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { base, expanded: list, request, send } = await setup(fixture);
    const task = familyTaskSchema.parse((await owner('POST', base + '/tasks', {
      title: '接孩子', date: '2028-02-29', time: '17:30', endTime: '18:00',
      category: '孩子', assigneeId: request.recipientId,
    })).json());
    const url = base + '/tasks/' + task.taskId;
    const moved = familyTaskSchema.parse((await owner('PATCH', url, {
      version: 1, date: '2028-03-01', time: '09:00', endTime: '10:00',
    })).json());
    expect(await list()).toMatchObject({ items: [{
      kind: 'rescheduled', status: 'rescheduled', date: '2028-03-01', time: '09:00', endTime: '10:00',
    }, { kind: 'assigned' }] });
    await owner('PATCH', url, { version: moved.version, date: '2028-03-01', time: '09:00', endTime: '10:00' });
    expect((await owner('PATCH', url, { version: moved.version, date: '2028-03-02', time: '11:00' })).statusCode).toBe(409);
    expect((await list()).unreadCount).toBe(2);
    familyTaskSchema.parse((await other('PATCH', url, {
      version: moved.version + 1, date: '2028-03-03', time: '12:00', endTime: null,
    })).json());
    expect((await list()).unreadCount).toBe(2);
    const handoff = await send('取快递');
    const legacy = (await other('GET', base + '/notifications')).json();
    expect(legacy).toMatchObject({ unreadCount: 1, items: [{ kind: 'request' }] });
    expect(legacy.items[0]).not.toHaveProperty('endTime');
    expect(legacy.items[0]).not.toHaveProperty('responsible');
    expect((await other('PATCH', handoff.url, { action: 'accept', version: 2 })).statusCode).toBe(200);
    expect((await list()).items.filter(({ taskId, kind }) => taskId === handoff.task.taskId && kind === 'assigned'))
      .toEqual([]);
  }));
