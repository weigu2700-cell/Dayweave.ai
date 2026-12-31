import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFamilyResponseSchema, familyTaskSchema } from '@dayweave/contracts';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { DrizzleTasksRepository } from '../src/modules/families/tasks/family-tasks.repository.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '春日小屋', displayName: '小雨' };
const draft = { title: '钢琴课', category: '孩子', date: '2028-02-29', time: '16:30' };
const series = () => ({ ...draft, weeklyCount: 3, submissionId: randomUUID(), steps: ['带琴谱'] });

it('updates selected weekly times independently and restores them without touching omitted weeks', () =>
  withFamilyHttp(async ({ owner, other }) => {
    const { familyId, memberId } = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const tasks = `/api/families/${familyId}/tasks`;
    const url = tasks + '/weekly-time';
    const saved = await owner('POST', tasks, { ...series(), assigneeId: memberId });
    const [first, middle, last] = familyTaskSchema.array().length(3).parse(saved.json());
    assert(first && middle && last);
    const start = { taskId: first.taskId, version: 1, time: null };
    const end = { taskId: last.taskId, version: 1, time: '18:15' };
    expect((await other('PATCH', url, [start, end])).statusCode).toBe(404);

    for (const invalid of [
      [], [start, { ...start, taskId: start.taskId.toUpperCase() }], [{ ...end, time: '24:00' }],
      [{ ...end, version: 0 }], [{ ...end, date: draft.date }],
      Array.from({ length: 13 }, () => ({ ...end, taskId: randomUUID() })),
    ]) {
      expect((await owner('PATCH', url, invalid)).statusCode).toBe(400);
    }

    const response = await owner('PATCH', url, [end, start]);
    expect(response.statusCode).toBe(200);
    const changed = familyTaskSchema.array().length(2).parse(response.json());
    const a = { ...first, time: null, version: 2 };
    const b = { ...last, time: end.time, version: 2 };
    expect(changed).toEqual(expect.arrayContaining([a, b]));
    expect((await owner('GET', tasks)).json()).toEqual([a, middle, b]);
    expect((await owner('PATCH', url, [{ ...start, version: 2, time: '08:00' }, end])).statusCode).toBe(409);
    const restore = changed.map(({ taskId, version }) => ({ taskId, version, time: draft.time }));
    expect((await owner('PATCH', url, restore)).statusCode).toBe(200);
    expect((await owner('GET', tasks)).json()).toEqual([{ ...first, version: 3 }, middle, { ...last, version: 3 }]);
  }));

it('rejects the whole batch if any target is stale, hidden or outside the series', () =>
  withFamilyHttp(async ({ owner }) => {
    const create = async () => createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const tasks = `/api/families/${(await create()).familyId}/tasks`;
    const foreign = `/api/families/${(await create()).familyId}/tasks`;
    const [first, second, third] = familyTaskSchema.array().parse((await owner('POST', tasks, series())).json());
    const [different] = familyTaskSchema.array().parse((await owner('POST', tasks, series())).json());
    const single = familyTaskSchema.parse((await owner('POST', tasks, draft)).json());
    assert(first && second && third && different);
    const start = { taskId: first.taskId, version: 1, time: '09:00' };
    expect((await owner('PATCH', foreign + '/weekly-time', [start])).statusCode).toBe(409);
    const undated = await owner('PATCH', tasks + '/' + second.taskId, { version: 1, date: null, time: null });
    expect(undated.statusCode).toBe(200);
    const removed = await owner('PATCH', tasks + '/' + third.taskId + '/trash', { version: 1, trashed: true });
    expect(removed.statusCode).toBe(200);
    const before = (await owner('GET', tasks)).json();

    for (const taskId of [single.taskId, different.taskId, randomUUID(), second.taskId, third.taskId]) {
      const version = taskId === second.taskId || taskId === third.taskId ? 2 : 1;
      const batch = [start, { taskId, version, time: '18:00' }];
      expect((await owner('PATCH', tasks + '/weekly-time', batch)).statusCode).toBe(409);
    }

    expect((await owner('GET', tasks)).json()).toEqual(before);
  }));

it('rechecks completion after a lock wait even when the edit version has not changed', () =>
  withFamilyHttp(async ({ owner, db }) => {
    const { familyId } = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const tasks = `/api/families/${familyId}/tasks`;
    const rows = familyTaskSchema.array().length(3).parse((await owner('POST', tasks, series())).json());
    const batch = rows.map(({ taskId, version }) => ({ taskId, version, time: '10:30' }));
    const [first, second, third] = rows;
    assert(third);
    const [reader] = (await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    )).rows;
    assert(reader);

    await withMigrationDatabase('test', async (writer) => {
      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL search_path TO ${sql.identifier(reader.name)}`);
        await new DrizzleTasksRepository(tx).update(familyId, third.taskId, { completed: true });
        const pending = owner('PATCH', tasks + '/weekly-time', batch);

        await vi.waitFor(async () => {
          const waiting = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${reader.pid}))`);
          expect(waiting.rowCount).toBe(1);
        });

        return { pending };
      });

      expect((await pending).statusCode).toBe(409);
    });

    expect((await owner('GET', tasks)).json()).toEqual([first, second, { ...third, completed: true }]);
  }));

it('validates every occurrence before changing weekly intervals together', () =>
  withFamilyHttp(async ({ owner }) => {
    const { familyId } = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const tasks = `/api/families/${familyId}/tasks`;
    const url = tasks + '/weekly-time';
    const response = await owner('POST', tasks, { ...series(), endTime: '17:30' });
    const rows = familyTaskSchema.array().length(3).parse(response.json());
    expect(rows.map((task) => task.endTime)).toEqual(['17:30', '17:30', '17:30']);
    const batch = rows.map(({ taskId, version }) => ({ taskId, version, time: '17:00' }));
    const [a, b, c] = batch;
    assert(a && b && c);
    expect((await owner('PATCH', url, [a, { ...b, time: null }])).statusCode).toBe(409);
    expect((await owner('GET', tasks)).json()).toEqual(rows);
    const changed = await owner('PATCH', url, [a, { ...b, endTime: null }, { ...c, endTime: '18:00' }]);
    const saved = familyTaskSchema.array().parse(changed.json());
    expect(saved.map((task) => task.endTime)).toEqual(['17:30', undefined, '18:00']);
  }));
