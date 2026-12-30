import { createFamilyResponseSchema, familyTaskSchema } from '@dayweave/contracts';
import { FamilyInvitationsService } from '../src/modules/families/family-invitations.service.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '春日小屋', displayName: '小雨' };
const draft = { title: '买燕麦', date: '2028-02-29', category: '采购' };

it('shares a task, scopes updates to the family and retains it after leaving', () =>
  withFamilyHttp(async ({ app, owner, ownerId, other, otherId, logs }) => {
    async function createHome() {
      const response = await owner('POST', '/api/families', home);
      return createFamilyResponseSchema.parse(response.json()).familyId;
    }

    const id = await createHome();
    const family = `/api/families/${id}`;
    const url = family + '/tasks';
    const invitations = app.get(FamilyInvitationsService);
    const { token } = await invitations.createInvitation(ownerId, id);
    const { memberId } = await invitations.acceptInvitation(otherId, { token, displayName: '小满' });
    const created = await other('POST', url, draft);
    expect(created.statusCode).toBe(201);
    const task = familyTaskSchema.parse(created.json());
    expect(task).toMatchObject({ ...draft, completed: false });
    const target = url + '/' + task.taskId;
    const wrong = `/api/families/${await createHome()}/tasks`;
    expect((await owner('GET', wrong)).json()).toEqual([]);
    const cross = await owner('PATCH', wrong + '/' + task.taskId, { completed: true });
    expect(cross.statusCode).toBe(404);
    expect((await owner('GET', url)).json()).toEqual([task]);

    for (const completed of [true, true, false]) {
      const response = await owner('PATCH', target, { completed });
      expect(response.statusCode).toBe(200);
      expect((await other('GET', url)).json()).toEqual([{ ...task, completed }]);
    }

    const left = await other('POST', `${family}/members/${memberId}/leave`);
    expect(left.statusCode).toBe(204);
    expect((await other('GET', url)).statusCode).toBe(404);
    expect((await other('POST', url, draft)).statusCode).toBe(404);
    expect((await other('PATCH', target, { completed: true })).statusCode).toBe(404);
    expect((await owner('GET', url)).json()).toEqual([task]);
    expect(logs.join('')).not.toContain(draft.title);
  }));

it('rejects forged or invalid fields and permits undated tasks', () =>
  withFamilyHttp(async ({ app, owner }) => {
    const result = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(result.json());
    const url = `/api/families/${familyId}/tasks`;
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(401);

    for (const fields of [
      { title: '  ' }, { title: '字'.repeat(101) }, { category: '未知' },
      { date: '2027-02-29' }, { date: '0000-01-01' }, { familyId }, { completed: true },
    ]) {
      const denied = await owner('POST', url, { ...draft, ...fields });
      expect(denied.statusCode).toBe(400);
    }

    const created = await owner('POST', url, { ...draft, date: null });
    expect(created.headers['cache-control']).toBe('no-store');
    const task = familyTaskSchema.parse(created.json());
    expect(task.date).toBeNull();
    const forged = await owner('PATCH', url + '/' + task.taskId, { completed: true, title: '改名' });
    expect(forged.statusCode).toBe(400);
    expect((await owner('GET', url)).json()).toEqual([task]);
  }));

it('keeps wall time with its day and changes both independently of completion', () =>
  withFamilyHttp(async ({ owner, other }) => {
    const family = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(family.json());
    const url = `/api/families/${familyId}/tasks`;
    const created = await owner('POST', url, { ...draft, time: '00:00' });
    const task = familyTaskSchema.parse(created.json());
    expect(task.time).toBe('00:00');
    const target = url + '/' + task.taskId;
    const next = { date: '2027-12-31', time: '23:59' };
    expect((await other('PATCH', target, next)).statusCode).toBe(404);

    for (const fields of [
      { time: '24:00' }, { time: '08:60' }, { time: '8:00' },
      { time: '08:00:00' }, { date: null, time: '08:00' },
    ]) {
      expect((await owner('POST', url, { ...draft, ...fields })).statusCode).toBe(400);
      expect((await owner('PATCH', target, { ...next, ...fields })).statusCode).toBe(400);
    }

    expect((await owner('PATCH', target, { date: null })).statusCode).toBe(400);
    expect((await owner('GET', url)).json()).toEqual([task]);
    await owner('PATCH', target, { completed: true });
    const changed = await owner('PATCH', target, next);
    expect(changed.json()).toEqual({ ...task, ...next, completed: true });
    await owner('PATCH', target, { date: null, time: null });
    expect((await owner('GET', url)).json()).toEqual([
      { ...task, date: null, time: null, completed: true },
    ]);
  }));
