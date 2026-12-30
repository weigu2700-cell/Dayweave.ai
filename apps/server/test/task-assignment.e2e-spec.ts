import assert from 'node:assert/strict';
import {
  createFamilyResponseSchema,
  familyMemberSummarySchema,
  familyTaskSchema,
} from '@dayweave/contracts';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { DrizzleMembersRepository } from '../src/modules/families/members/family-members.repository.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '春日小屋', displayName: '小雨' };
const draft = { title: '买燕麦', date: null, category: '采购' };

it('assigns within the family and clears assignments when a member leaves or is removed', () =>
  withFamilyHttp(async ({ app, db, owner, ownerId, other, otherId }) => {
    async function createHome() {
      const result = await owner('POST', '/api/families', home);
      return createFamilyResponseSchema.parse(result.json());
    }

    const { familyId, memberId } = await createHome();
    const foreign = await createHome();
    const base = `/api/families/${familyId}`;
    const tasks = base + '/tasks';
    const invitations = app.get(FamilyInvitationsService);

    async function join() {
      const { token } = await invitations.createInvitation(ownerId, familyId);
      return invitations.acceptInvitation(otherId, {
        token,
        displayName: '小满',
      });
    }

    const child = await owner('POST', base + '/members', {
      displayName: '孩子',
    });
    const { memberId: childId } = familyMemberSummarySchema.parse(child.json());
    const created = await owner('POST', tasks, {
      ...draft,
      assigneeId: childId,
    });
    const task = familyTaskSchema.parse(created.json());
    expect(task.assigneeId).toBe(childId);
    const target = tasks + '/' + task.taskId;
    const url = target + '/assignee';
    const empty = { ...task, version: 2, assigneeId: null };
    const wrong = { assigneeId: foreign.memberId };
    const assign = (version: number, assigneeId: string | null) => other('PATCH', url, { version, assigneeId });

    const origin = 'http://localhost:3000';
    const preflight = await app.inject({
      method: 'OPTIONS',
      url,
      headers: { origin, 'access-control-request-method': 'PATCH' },
    });
    expect(preflight.headers['access-control-allow-origin']).toBe(origin);
    expect((await app.inject({ method: 'PATCH', url })).statusCode).toBe(401);
    expect((await assign(1, null)).statusCode).toBe(404);
    expect((await owner('POST', tasks, { ...draft, ...wrong })).statusCode).toBe(404);
    expect((await owner('PATCH', url, { ...wrong, version: 1 })).statusCode).toBe(404);
    expect((await owner('PATCH', url, { version: 1, completed: true })).statusCode).toBe(400);
    expect((await owner('PATCH', url, { assigneeId: null })).statusCode).toBe(400);
    const cross = url.replace(familyId, foreign.familyId);
    expect((await owner('PATCH', cross, { version: 1, assigneeId: null })).statusCode).toBe(404);
    expect((await owner('GET', tasks)).json()).toEqual([task]);

    await expect(
      db.execute(sql`UPDATE family_tasks SET assignee_id = ${foreign.memberId}
      WHERE id = ${task.taskId}`),
    ).rejects.toMatchObject({ cause: { code: '23503' } });

    const removed = await owner('DELETE', base + '/members/' + childId);
    expect(removed.statusCode).toBe(204);
    expect((await owner('GET', tasks)).json()).toEqual([empty]);

    const first = await join();
    expect((await assign(1, memberId)).statusCode).toBe(409);
    const delegated = await assign(2, memberId);
    expect(delegated.statusCode).toBe(200);
    expect(delegated.headers['cache-control']).toBe('no-store');
    expect(delegated.json()).toEqual({ ...task, version: 3, assigneeId: memberId });
    expect((await assign(3, null)).json()).toEqual({ ...empty, version: 4 });
    expect((await assign(4, first.memberId)).statusCode).toBe(200);
    const left = await other('POST', base + '/members/' + first.memberId + '/leave');
    expect(left.statusCode).toBe(204);
    expect((await join()).memberId).not.toBe(first.memberId);
    expect((await assign(6, first.memberId)).statusCode).toBe(404);
    expect((await owner('GET', tasks)).json()).toEqual([{ ...empty, version: 6 }]);
  }));

it('waits for concurrent removal before deciding whether assignment is valid', () =>
  withFamilyHttp(async ({ owner, db }) => {
    const result = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(result.json());
    const base = `/api/families/${familyId}`;
    const child = await owner('POST', base + '/members', {
      displayName: '孩子',
    });
    const { memberId } = familyMemberSummarySchema.parse(child.json());
    const created = await owner('POST', base + '/tasks', draft);
    const task = familyTaskSchema.parse(created.json());
    const url = `${base}/tasks/${task.taskId}/assignee`;
    const {
      rows: [session],
    } = await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    );
    assert(session);

    await withMigrationDatabase('test', async (writer) => {
      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL search_path TO ${sql.identifier(session.name)}`);
        await new DrizzleMembersRepository(tx).markRemoved(familyId, memberId);
        const pending = owner('PATCH', url, { version: 1, assigneeId: memberId });

        await vi.waitFor(async () => {
          const waiting = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${session.pid}))`);
          expect(waiting.rowCount).toBe(1);
        });

        return { pending };
      });

      expect((await pending).statusCode).toBe(404);
    });

    expect((await owner('GET', base + '/tasks')).json()).toEqual([task]);
  }));
