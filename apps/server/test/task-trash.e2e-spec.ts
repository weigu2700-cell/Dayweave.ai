import assert from 'node:assert/strict';
import { createFamilyResponseSchema, familyTaskSchema, trashedTaskSchema } from '@dayweave/contracts';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { DrizzleTasksRepository } from '../src/modules/families/tasks/family-tasks.repository.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '小屋', displayName: '小林' };
const draft = { title: '买早餐', date: null, category: '采购', steps: ['牛奶'] };

it('limits trash to continuous memberships and restores the original task exactly once', () =>
  withFamilyHttp(async ({ owner, other, db, app, ownerId, otherId }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const base = `/api/families/${familyId}`;
    const tasks = base + '/tasks';
    const trash = tasks + '/trash';
    const invitations = app.get(FamilyInvitationsService);

    async function join() {
      const { token } = await invitations.createInvitation(ownerId, familyId);
      return invitations.acceptInvitation(otherId, { token, displayName: '小满' });
    }

    const task = familyTaskSchema.parse((await owner('POST', tasks, draft)).json());
    const item = tasks + '/' + task.taskId;
    assert(task.steps?.[0]);
    const step = item + '/steps/' + task.steps[0].stepId;
    const move = item + '/trash';
    const remove = { version: 1, trashed: true };
    const second = await owner('POST', '/api/families', home);
    const foreign = createFamilyResponseSchema.parse(second.json());
    const cross = move.replace(familyId, foreign.familyId);
    expect((await owner('PATCH', cross, remove)).statusCode).toBe(404);
    const restore = { version: 2, trashed: false };
    expect((await app.inject({ method: 'GET', url: trash })).statusCode).toBe(401);
    expect((await other('GET', trash)).statusCode).toBe(404);
    expect((await owner('PATCH', move, { ...remove, version: 0 })).statusCode).toBe(400);
    expect((await owner('PATCH', move, { ...remove, version: 2 })).statusCode).toBe(409);
    await owner('PATCH', item, { completed: true });
    await owner('PATCH', step, { done: true });
    expect((await owner('PATCH', move, remove)).statusCode).toBe(200);
    expect((await owner('GET', tasks)).json()).toEqual([]);
    expect((await owner('PATCH', item, { completed: false })).statusCode).toBe(404);
    expect((await owner('PATCH', step, { done: false })).statusCode).toBe(404);
    expect((await owner('PATCH', item + '/assignee', { version: 2, assigneeId: null })).statusCode).toBe(404);
    expect((await owner('GET', trash.replace(familyId, foreign.familyId))).json()).toEqual([]);
    expect((await owner('PATCH', cross, restore)).statusCode).toBe(404);
    const listing = await owner('GET', trash);
    expect(listing.headers['cache-control']).toBe('no-store');
    expect(trashedTaskSchema.array().parse(listing.json())).toMatchObject([{ taskId: task.taskId, version: 2 }]);

    const first = await join();
    expect((await other('GET', trash)).json()).toEqual([]);
    expect((await other('PATCH', move, restore)).statusCode).toBe(404);
    expect((await owner('PATCH', move, restore)).json()).toMatchObject({
      taskId: task.taskId, completed: true, steps: [{ stepId: task.steps[0].stepId, title: '牛奶', done: true }],
    });
    expect((await owner('PATCH', move, restore)).statusCode).toBe(404);
    await owner('PATCH', item + '/assignee', { version: 3, assigneeId: first.memberId });
    expect((await other('PATCH', move, { ...remove, version: 4 })).statusCode).toBe(200);
    expect((await other('GET', trash)).json()).toHaveLength(1);
    await other('POST', base + '/members/' + first.memberId + '/leave');
    await join();
    expect((await other('GET', trash)).json()).toEqual([]);
    const current = { ...restore, version: 6 };
    expect((await other('PATCH', move, current)).statusCode).toBe(404);
    expect((await owner('PATCH', move, { ...restore, version: 5 })).statusCode).toBe(409);
    expect((await owner('PATCH', move, current)).json()).toMatchObject({ assigneeId: null });
    expect((await other('GET', tasks)).json()).toHaveLength(1);
    await owner('PATCH', move, { ...remove, version: 7 });
    await db.execute(sql`UPDATE family_tasks SET deleted_at = clock_timestamp() - interval '720 hours'`);
    expect((await owner('GET', trash)).json()).toEqual([]);
    expect((await owner('PATCH', move, { ...restore, version: 8 })).statusCode).toBe(404);
    expect((await owner('GET', tasks)).json()).toEqual([]);
  }));

it('serializes simultaneous restores on separate database connections', () =>
  withFamilyHttp(async ({ owner, db }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId, memberId } = createFamilyResponseSchema.parse(created.json());
    const tasks = `/api/families/${familyId}/tasks`;
    const task = familyTaskSchema.parse((await owner('POST', tasks, draft)).json());
    const move = tasks + '/' + task.taskId + '/trash';
    await owner('PATCH', move, { version: 1, trashed: true });
    const restore = { version: 2, trashed: false };
    const [session] = (await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    )).rows;
    assert(session);

    await withMigrationDatabase('test', async (writer) => {
      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL search_path TO ${sql.identifier(session.name)}`);
        const first = await new DrizzleTasksRepository(tx).move(familyId, memberId, task.taskId, restore);
        expect(first).toMatchObject({ taskId: task.taskId, version: 3 });
        const pending = owner('PATCH', move, restore);

        await vi.waitFor(async () => {
          const waiting = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${session.pid}))`);
          expect(waiting.rowCount).toBe(1);
        });

        return { pending };
      });

      expect((await pending).statusCode).toBe(404);
    });

    expect((await owner('GET', tasks)).json()).toEqual([{ ...task, version: 3 }]);
  }));
