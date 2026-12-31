import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFamilyResponseSchema, editableTask, familyTaskSchema } from '@dayweave/contracts';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { DrizzleTasksRepository } from '../src/modules/families/tasks/family-tasks.repository.js';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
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

    const invalid = url + '/not-a-uuid';
    const anonymous = await app.inject({ method: 'PATCH', url: invalid, payload: { completed: 'yes' } });
    expect(anonymous.statusCode).toBe(401);
    expect((await owner('PATCH', invalid, { completed: true })).statusCode).toBe(400);

    for (const fields of [
      { prototype: 'unexpected' },
      { submissionId: 'invalid' },
      { title: '  ' }, { title: '字'.repeat(101) }, { category: '未知' },
      { date: '2027-02-29' }, { date: '0000-01-01' }, { familyId }, { completed: true },
    ]) {
      const denied = await owner('POST', url, { ...draft, ...fields });
      expect(denied.statusCode).toBe(400);
    }

    const created = await owner('POST', url, { ...draft, title: '  买燕麦  ', date: null });
    expect(created.headers['cache-control']).toBe('no-store');
    const task = familyTaskSchema.parse(created.json());
    expect(task.title).toBe(draft.title);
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
    expect(task.version).toBe(1);
    const target = url + '/' + task.taskId;
    const next = { version: 1, date: '2027-12-31', time: '23:59' };
    expect((await other('PATCH', target, next)).statusCode).toBe(404);

    for (const fields of [
      { time: '24:00' }, { time: '08:60' }, { time: '8:00' },
      { time: '08:00:00' }, { date: null, time: '08:00' },
    ]) {
      expect((await owner('POST', url, { ...draft, ...fields })).statusCode).toBe(400);
      expect((await owner('PATCH', target, { ...next, ...fields })).statusCode).toBe(400);
    }

    expect((await owner('PATCH', target, { version: 1, date: null })).statusCode).toBe(400);
    expect((await owner('PATCH', target, { date: null, time: null })).statusCode).toBe(400);
    expect((await owner('PATCH', target, { ...next, version: 0 })).statusCode).toBe(400);
    expect((await owner('GET', url)).json()).toEqual([task]);
    await owner('PATCH', target, { completed: true });
    const changed = await owner('PATCH', target, next);
    expect(changed.json()).toEqual({ ...task, ...next, version: 2, completed: true });
    await owner('PATCH', target, { version: 2, date: null, time: null });
    expect((await owner('GET', url)).json()).toEqual([
      { ...task, version: 3, date: null, time: null, completed: true },
    ]);
  }));

it('rejects a stale schedule after waiting for a concurrent edit to commit', () =>
  withFamilyHttp(async ({ owner, db }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const url = `/api/families/${familyId}/tasks`;
    const task = familyTaskSchema.parse((await owner('POST', url, draft)).json());
    const change = { version: 1, date: '2028-03-01', time: '14:30' };
    const { rows: [reader] } = await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    );
    assert(reader);

    await withMigrationDatabase('test', async (writer) => {
      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL search_path TO ${sql.identifier(reader.name)}`);
        const saved = await new DrizzleTasksRepository(tx).update(familyId, task.taskId, change);
        expect(saved).toMatchObject({ ...change, version: 2 });
        const stale = { ...change, time: '16:00' };
        const pending = Promise.resolve(owner('PATCH', url + '/' + task.taskId, stale));

        await vi.waitFor(async () => {
          const blocked = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${reader.pid}))`);
          expect(blocked.rowCount).toBe(1);
        });

        return { pending };
      });

      expect((await pending).statusCode).toBe(409);
    });

    expect((await owner('GET', url)).json()).toEqual([{ ...task, ...change, version: 2 }]);
  }));

it('scopes retries to the account and rechecks membership even if the assignee left', () =>
  withFamilyHttp(async ({ app, owner, ownerId, other, otherId }) => {
    const { familyId } = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const family = `/api/families/${familyId}`;
    const url = family + '/tasks';
    const invitations = app.get(FamilyInvitationsService);
    const { token } = await invitations.createInvitation(ownerId, familyId);
    const { memberId } = await invitations.acceptInvitation(otherId, { token, displayName: '小满' });
    const input = { ...draft, submissionId: randomUUID(), assigneeId: memberId };
    const task = familyTaskSchema.parse((await owner('POST', url, input)).json());
    const second = familyTaskSchema.parse((await other('POST', url, input)).json());
    expect(second.taskId).not.toBe(task.taskId);
    expect((await other('POST', `${family}/members/${memberId}/leave`)).statusCode).toBe(204);
    expect((await other('POST', url, input)).statusCode).toBe(404);
    const replay = await owner('POST', url, input);
    expect(replay.json()).toEqual({ ...task, version: 2, assigneeId: null });
    expect((await owner('GET', url)).json()).toHaveLength(2);
  }));

it.each(['once', 'weekly'])('waits for a concurrent %s create and replays only the same submission', (mode) =>
  withFamilyHttp(async ({ owner, ownerId, db }) => {
    const { familyId } = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const url = `/api/families/${familyId}/tasks`;
    const schedule = mode === 'weekly' ? { date: draft.date, weeklyCount: 12 } : { date: null };
    const input = { title: '买早餐', category: '采购' as const, ...schedule, steps: ['牛奶'], submissionId: randomUUID() };
    const { rows: [reader] } = await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    );
    assert(reader);

    await withMigrationDatabase('test', async (writer) => {
      const { pending, task } = await writer.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL search_path TO ${sql.identifier(reader.name)}`);
        const task = await new DrizzleTasksRepository(tx).create(familyId, input, ownerId);
        assert(task);
        const pending = Promise.resolve(owner('POST', url, input));

        await vi.waitFor(async () => {
          const blocked = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${reader.pid}))`);
          expect(blocked.rowCount).toBe(1);
        });

        return { pending, task };
      });

      const replay = await pending;
      expect(replay.statusCode).toBe(201);
      expect(replay.json()).toEqual(task);

      if (mode === 'weekly') {
        expect(task).toHaveLength(12);
        expect((await owner('GET', url)).json()).toHaveLength(12);
        return;
      }

      assert(!Array.isArray(task));
      expect((await owner('GET', url)).json()).toEqual([task]);
      expect((await owner('POST', url, { ...input, steps: [] })).statusCode).toBe(409);
      const move = await owner('PATCH', `${url}/${task.taskId}/trash`, { version: 1, trashed: true });
      expect(move.statusCode).toBe(200);
      expect((await owner('POST', url, input)).statusCode).toBe(409);
      expect((await owner('GET', url)).json()).toEqual([]);
      expect((await owner('POST', url, { ...input, submissionId: randomUUID() })).statusCode).toBe(201);
    });
  }));

it('checks weekly bounds and membership, replays current occurrences and never replaces a deleted one', () =>
  withFamilyHttp(async ({ owner, other, db }) => {
    const { familyId } = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const url = `/api/families/${familyId}/tasks`;
    const input = {
      ...draft, date: '2027-12-30', time: '08:30', steps: ['牛奶'], submissionId: randomUUID(), weeklyCount: 2,
    };
    expect((await other('POST', url, input)).statusCode).toBe(404);

    for (const fields of [
      { date: null }, { date: '9999-12-26' }, { submissionId: undefined },
      { weeklyCount: 1 }, { weeklyCount: 2.5 }, { weeklyCount: 13 },
    ]) {
      expect((await owner('POST', url, { ...input, ...fields })).statusCode).toBe(400);
    }

    expect((await owner('GET', url)).json()).toEqual([]);

    // 第二次写入失败时，首条和提交标识也必须一起回滚。
    await db.execute(sql`ALTER TABLE family_tasks ADD CONSTRAINT reject_second CHECK (scheduled_on <> '2028-01-06')`);
    expect((await owner('POST', url, input)).statusCode).toBe(500);
    expect((await owner('GET', url)).json()).toEqual([]);
    await db.execute(sql`ALTER TABLE family_tasks DROP CONSTRAINT reject_second`);
    const created = await owner('POST', url, input);
    expect(created.statusCode).toBe(201);
    const [first, second] = familyTaskSchema.array().length(2).parse(created.json());
    assert(first?.weekly && first.steps?.[0] && second?.steps?.[0]);
    const { seriesId } = first.weekly;
    expect(first).toMatchObject({ date: input.date, time: input.time, weekly: { seriesId, index: 1, count: 2 } });
    expect(second).toMatchObject({ date: '2028-01-06', time: input.time, weekly: { seriesId, index: 2, count: 2 } });
    expect(first.steps[0].done).toBe(false);
    expect(second.steps[0].done).toBe(false);
    expect(second.taskId).not.toBe(first.taskId);
    expect(second.steps[0].stepId).not.toBe(first.steps[0].stepId);
    const target = `${url}/${second.taskId}`;
    const step = await owner('PATCH', `${target}/steps/${second.steps[0].stepId}`, { done: true });
    expect(step.statusCode).toBe(200);
    const updated = { ...second, steps: [{ ...second.steps[0], done: true }] };
    expect((await owner('POST', url, input)).json()).toEqual([first, updated]);
    expect((await owner('POST', url, { ...input, weeklyCount: 3 })).statusCode).toBe(409);
    const removed = await owner('PATCH', target + '/trash', { version: 1, trashed: true });
    expect(removed.statusCode).toBe(200);
    expect((await owner('POST', url, input)).statusCode).toBe(409);
    expect((await owner('GET', url)).json()).toEqual([first]);
  }));

it('stores only explicit same-day intervals and preserves them on legacy edits and restore', () =>
  withFamilyHttp(async ({ owner, other, db }) => {
    const { familyId } = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const url = `/api/families/${familyId}/tasks`;
    const input = { ...draft, time: '09:00', endTime: '10:00', submissionId: randomUUID() };

    for (const invalid of [
      { date: null }, { time: null }, { endTime: '09:00' }, { endTime: '08:00' }, { endTime: '24:00' },
    ]) {
      expect((await owner('POST', url, { ...input, ...invalid })).statusCode).toBe(400);
    }

    const task = familyTaskSchema.parse((await owner('POST', url, input)).json());
    expect(task.endTime).toBe('10:00');
    expect((await owner('POST', url, input)).json()).toEqual(task);
    expect((await owner('POST', url, { ...input, endTime: '11:00' })).statusCode).toBe(409);
    const target = url + '/' + task.taskId;
    const legacy = { version: 1, date: input.date, time: '09:30' };
    expect((await other('PATCH', target, { ...legacy, endTime: '12:00' })).statusCode).toBe(404);
    expect((await owner('PATCH', target, { ...legacy, time: '10:00' })).statusCode).toBe(409);
    expect((await owner('PATCH', target, legacy)).json()).toMatchObject({ time: '09:30', endTime: '10:00' });
    await expect(db.execute(sql`UPDATE family_tasks SET scheduled_end_time = '09:15'`))
      .rejects.toMatchObject({ cause: { constraint: 'task_end_after_start' } });

    const edit = { ...editableTask(task), version: 2, endTime: '11:00' };
    expect((await owner('PATCH', target, edit)).json()).toMatchObject({ endTime: '11:00' });
    expect((await owner('PATCH', target + '/trash', { version: 3, trashed: true })).statusCode).toBe(200);
    expect((await owner('GET', url + '/trash')).json()).toMatchObject([{ endTime: '11:00' }]);
    const restored = await owner('PATCH', target + '/trash', { version: 4, trashed: false });
    expect(restored.json()).toMatchObject({ version: 5, endTime: '11:00' });
    expect((await owner('PATCH', target, { ...legacy, version: 5, endTime: null })).statusCode).toBe(200);
    expect((await owner('GET', url)).json()).toEqual([{ ...task, ...legacy, version: 6, endTime: undefined }]);
  }));
