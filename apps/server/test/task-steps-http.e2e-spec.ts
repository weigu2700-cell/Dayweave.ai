import assert from 'node:assert/strict';
import {
  createFamilyResponseSchema,
  familyTaskSchema,
  taskDraftSchema,
} from '@dayweave/contracts';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { DrizzleTasksRepository } from '../src/modules/families/tasks/family-tasks.repository.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '春日小屋', displayName: '小雨' };
const draft = { title: '买早餐', date: null, category: '采购' };

it('validates step titles and initializes every entry as unchecked', () =>
  withFamilyHttp(async ({ owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const url = `/api/families/${familyId}/tasks`;

    for (const steps of [
      ['  '], ['\0'], ['\ud800'], ['字'.repeat(101)], Array<string>(21).fill('甲'),
      [{ title: '已完成', done: true }], null, '牛奶',
    ]) {
      const response = await owner('POST', url, { ...draft, steps });
      expect(response.statusCode).toBe(400);
    }

    expect((await owner('GET', url)).json()).toEqual([]);
    const input = { ...draft, steps: Array<string>(20).fill('  ' + '🍞'.repeat(100)) };
    expect(taskDraftSchema.safeParse(input).success).toBe(false);
    const task = familyTaskSchema.parse((await owner('POST', url, input)).json());
    assert(task.steps?.[19]);
    expect(task.steps).toMatchObject(input.steps.map((title) => ({ title: title.trim(), done: false })));
    const ids = task.steps.map((step) => step.stepId);
    expect(new Set(ids).size).toBe(20);
    expect(ids).toEqual(ids.map((id) => id.toLowerCase()));
    const end = await owner('PATCH', `${url}/${task.taskId}/steps/${task.steps[19].stepId}`, { done: true });
    expect(familyTaskSchema.parse(end.json()).steps).toEqual(
      task.steps.map((step, index) => ({ ...step, done: index === 19 })),
    );
    const plain = familyTaskSchema.parse((await owner('POST', url, draft)).json());
    expect(plain.steps).toEqual([]);
    const foreign = await owner('PATCH', `${url}/${plain.taskId}/steps/${task.steps[19].stepId}`, { done: false });
    expect(foreign.statusCode).toBe(404);
  }));

it('scopes changes to the requested household and keeps parent status independent', () =>
  withFamilyHttp(async ({ app, owner, ownerId, other, otherId, logs }) => {
    const create = async () =>
      createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const { familyId, memberId: assigneeId } = await create();
    const family = `/api/families/${familyId}`;
    const steps = ['燕麦片', '鲜牛奶'];
    const schedule = { date: '2027-01-02', time: '08:15', assigneeId };
    const created = await owner('POST', family + '/tasks', { ...draft, ...schedule, steps });
    const task = familyTaskSchema.parse(created.json());
    expect(task).toMatchObject(schedule);
    const path = `/tasks/${task.taskId}`;
    const url = family + path + '/steps/';
    const [oats, milk] = task.steps ?? [];
    assert(oats && milk);
    expect([oats.title, milk.title]).toEqual(steps);
    const first = url + oats.stepId;
    const mark = { done: true };
    const origin = 'http://localhost:3000';
    const preflight = await app.inject({
      method: 'OPTIONS',
      url: first,
      headers: { origin, 'access-control-request-method': 'PATCH' },
    });
    expect(preflight.headers['access-control-allow-origin']).toBe(origin);
    const request = { method: 'PATCH', url: first, payload: mark } as const;
    expect((await app.inject(request)).statusCode).toBe(401);
    const headers = { origin: 'https://foreign.test' };
    expect((await app.inject({ ...request, headers })).statusCode).toBe(403);
    expect((await other('PATCH', first, mark)).statusCode).toBe(404);
    const wrong = `/api/families/${(await create()).familyId}${path}/steps/${oats.stepId}`;
    expect((await owner('PATCH', wrong, mark)).statusCode).toBe(404);

    for (const index of ['0', '-1', '00', '2.0', '20', '1e0']) {
      expect((await owner('PATCH', url + index, mark)).statusCode).toBe(400);
    }

    for (const invalid of [{ done: 1 }, { done: 'true' }, { ...mark, title: '改名' }]) {
      expect((await owner('PATCH', first, invalid)).statusCode).toBe(400);
    }

    expect((await owner('PATCH', url + task.taskId, mark)).statusCode).toBe(404);
    expect((await owner('GET', family + '/tasks')).json()).toEqual([task]);
    const invitations = app.get(FamilyInvitationsService);
    const { token } = await invitations.createInvitation(ownerId, familyId);
    const { memberId } = await invitations.acceptInvitation(otherId, { token, displayName: '小满' });

    for (const step of [oats, milk, milk]) {
      const changed = await other('PATCH', url + step.stepId, mark);
      expect(changed.statusCode).toBe(200);
      expect(changed.headers['cache-control']).toBe('no-store');
      expect(familyTaskSchema.parse(changed.json()).completed).toBe(false);
    }

    const parent = await owner('PATCH', family + path, { completed: true });
    expect(familyTaskSchema.parse(parent.json()).steps).toEqual([oats, milk].map((step) => ({ ...step, done: true })));
    await other('PATCH', first, { done: false });
    await other('POST', `${family}/members/${memberId}/leave`);
    expect((await other('PATCH', first, mark)).statusCode).toBe(404);
    expect((await owner('GET', family + '/tasks')).json()).toEqual([{
      ...task, completed: true, steps: [oats, { ...milk, done: true }],
    }]);
    expect(logs.join('')).not.toContain('燕麦片');
  }));

it('edits a completed task atomically and rejects obsolete edits and invalid steps', () =>
  withFamilyHttp(async ({ app, owner, ownerId, other, otherId }) => {
    const create = async () =>
      createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const { familyId, memberId } = await create();
    const foreign = await create();
    const url = `/api/families/${familyId}/tasks`;
    const input = { ...draft, assigneeId: memberId, steps: ['燕麦片'] };
    const task = familyTaskSchema.parse((await owner('POST', url, input)).json());
    const target = url + '/' + task.taskId;
    await owner('PATCH', target, { completed: true });
    const invitations = app.get(FamilyInvitationsService);
    const { token } = await invitations.createInvitation(ownerId, familyId);
    const { memberId: assigneeId } = await invitations.acceptInvitation(otherId, { token, displayName: '小满' });
    const fields = { title: '准备早餐', category: '家务', date: '2028-02-29', time: '07:30', assigneeId };
    assert(task.steps?.[0]);
    const current = { stepId: task.steps[0].stepId, title: '  煮燕麦  ' };
    const edit = { ...fields, version: 1, steps: [current], removedSteps: [] };
    const removal = { stepId: current.stepId, done: false };

    for (const invalid of [
      { steps: undefined, stepTitles: ['旧版'] }, { removedSteps: undefined },
      { steps: [current, { title: ' ' }] }, { steps: [current, { title: '字'.repeat(101) }] },
      { steps: [current, { title: '甲', done: true }] }, { steps: [current, current] },
      { steps: [current, { ...current, stepId: '1' }] },
      { steps: [current, ...Array.from({ length: 20 }, () => ({ title: '甲' }))] },
      { steps: [], removedSteps: [removal, removal] }, { removedSteps: [removal] },
      { steps: [{ ...current, stepId: task.taskId }], removedSteps: [removal] },
      { removedSteps: [{ stepId: task.taskId, done: false }] },
      { steps: [{ ...current, done: true }] },
      { title: '' }, { completed: false }, { steps: [] }, { date: null },
    ]) {
      expect((await other('PATCH', target, { ...edit, ...invalid })).statusCode).toBe(400);
    }

    const wrong = { ...edit, assigneeId: foreign.memberId };
    expect((await owner('PATCH', target, wrong)).statusCode).toBe(404);
    expect((await owner('PATCH', target.replace(familyId, foreign.familyId), wrong)).statusCode).toBe(404);
    const changed = await other('PATCH', target, edit);
    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toEqual({
      ...task, ...fields, completed: true, version: 2, steps: [{ stepId: current.stepId, title: '煮燕麦', done: false }],
    });
    expect((await owner('PATCH', target, { ...edit, title: '旧版' })).statusCode).toBe(409);
    expect((await owner('GET', url)).json()).toEqual([changed.json()]);
  }));

it('reorders, adds and removes steps on a completed task and undoes without losing later checks', () =>
  withFamilyHttp(async ({ owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const url = `/api/families/${familyId}/tasks`;
    const fields = { ...draft, time: null, assigneeId: null };
    const input = { ...fields, steps: ['牛奶', '鸡蛋', '牛奶'] };
    const task = familyTaskSchema.parse((await owner('POST', url, input)).json());
    const target = url + '/' + task.taskId;
    const [first, eggs, last] = task.steps ?? [];
    assert(first && eggs && last);
    const original = [first, eggs, last].map(({ stepId, title }) => ({ stepId, title }));
    const mark = (stepId: string, done: boolean) => owner('PATCH', target + '/steps/' + stepId, { done });
    await owner('PATCH', target, { completed: true });
    await mark(eggs.stepId, true);
    await mark(last.stepId, true);
    const edit = {
      ...fields, version: 1,
      steps: [original[2], { title: '  牛奶  ' }, original[0]],
      removedSteps: [{ stepId: eggs.stepId, done: true }],
    };
    const changed = familyTaskSchema.parse((await owner('PATCH', target, edit)).json());
    const added = changed.steps?.[1];
    assert(added);
    expect(original.map((step) => step.stepId)).not.toContain(added.stepId);
    expect(changed).toEqual({
      ...task, version: 2, completed: true,
      steps: [{ ...last, done: true }, { stepId: added.stepId, title: '牛奶', done: false }, first],
    });
    expect((await mark(eggs.stepId, false)).statusCode).toBe(404);

    const undo = {
      ...fields, version: 2, steps: original, removedSteps: [{ stepId: added.stepId, done: false }],
    };
    expect((await owner('PATCH', target, undo)).statusCode).toBe(400);
    const restore = { ...undo, restoreRemoved: true };
    await mark(first.stepId, true);
    await mark(added.stepId, true);
    expect((await owner('PATCH', target, restore)).statusCode).toBe(409);
    await mark(added.stepId, false);
    expect((await owner('PATCH', target, restore)).json()).toEqual({
      ...task, version: 3, completed: true, steps: original.map((step) => ({ ...step, done: true })),
    });
    expect((await owner('PATCH', target, restore)).statusCode).toBe(409);
  }));

it('rejects IDs from other tasks and from superseded removal snapshots', () =>
  withFamilyHttp(async ({ owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const url = `/api/families/${familyId}/tasks`;
    const input = { ...draft, steps: ['甲', '乙'] };
    const task = familyTaskSchema.parse((await owner('POST', url, input)).json());
    const other = familyTaskSchema.parse((await owner('POST', url, input)).json());
    const target = url + '/' + task.taskId;
    const [first, second] = task.steps ?? [];
    assert(first && second && other.steps?.[0]);
    const fields = { ...draft, time: null, assigneeId: null };
    const remove = {
      ...fields, version: 1, steps: [{ stepId: second.stepId, title: second.title }],
      removedSteps: [{ stepId: first.stepId, done: false }],
    };
    const foreign = { stepId: other.steps[0].stepId, title: '甲' };
    expect((await owner('PATCH', target, { ...remove, steps: [...remove.steps, foreign] })).statusCode).toBe(400);
    expect((await owner('PATCH', target, remove)).statusCode).toBe(200);
    const clear = { ...fields, version: 2, steps: [], removedSteps: [{ stepId: second.stepId, done: false }] };
    expect((await owner('PATCH', target, clear)).statusCode).toBe(200);
    const restore = { ...fields, version: 3, restoreRemoved: true, removedSteps: [] };

    for (const stepId of [first.stepId, foreign.stepId]) {
      expect((await owner('PATCH', target, { ...restore, steps: [{ stepId, title: '甲' }] })).statusCode).toBe(400);
    }

    const restored = await owner('PATCH', target, { ...restore, steps: remove.steps });
    expect(familyTaskSchema.parse(restored.json()).steps).toEqual([second]);
  }));

it.each(['toggle', 'rename', 'reorder', 'remove'])('preserves step identity and completion during concurrent %s', (action) =>
  withFamilyHttp(async ({ owner, db }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const url = `/api/families/${familyId}/tasks`;
    const steps = ['燕麦片', '鲜牛奶'];
    const task = familyTaskSchema.parse((await owner('POST', url, { ...draft, steps })).json());
    const target = url + '/' + task.taskId;
    const [oats, milk] = task.steps ?? [];
    assert(oats && milk);
    expect([oats.title, milk.title]).toEqual(steps);
    const fields = { ...taskDraftSchema.parse(draft), time: null, assigneeId: null, version: 1, removedSteps: [] };
    const renamed = [{ stepId: oats.stepId, title: '水果' }, { stepId: milk.stepId, title: '牛奶' }];
    const edit = action === 'remove'
      ? { ...fields, steps: [renamed[1]], removedSteps: [{ stepId: oats.stepId, done: false }] }
      : { ...fields, steps: renamed };
    const { rows: [reader] } = await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    );
    assert(reader);

    await withMigrationDatabase('test', async (writer) => {
      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL search_path TO ${sql.identifier(reader.name)}`);

        if (action === 'reorder') {
          const reversed = [milk, oats].map(({ stepId, title }) => ({ stepId, title }));
          await new DrizzleTasksRepository(tx).update(familyId, task.taskId, { ...fields, steps: reversed });
        } else {
          await new DrizzleTasksRepository(tx).setStep(familyId, task.taskId, oats.stepId, true);
        }

        // Fastify inject 在 then 时才触发请求，先启动请求再检查锁等待。
        const pending = Promise.resolve(action === 'rename' || action === 'remove'
          ? owner('PATCH', target, edit)
          : owner('PATCH', target + '/steps/' + milk.stepId, { done: true }));

        await vi.waitFor(async () => {
          const blocked = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${reader.pid}))`);
          expect(blocked.rowCount).toBe(1);
        });

        return { pending };
      });

      expect((await pending).statusCode).toBe(action === 'remove' ? 409 : 200);
    });

    const [saved] = familyTaskSchema.array().parse((await owner('GET', url)).json());

    if (action === 'reorder') {
      expect(saved?.steps).toEqual([{ ...milk, done: true }, oats]);
      expect(saved?.version).toBe(2);
      return;
    }

    expect(saved?.version).toBe(action === 'rename' ? 2 : 1);
    const expected = [oats, milk].map((step, index) => ({
      ...step,
      title: action === 'rename' ? renamed[index]?.title : step.title,
      done: index === 0 || action === 'toggle',
    }));
    expect(saved?.steps).toEqual(expected);
  }));
