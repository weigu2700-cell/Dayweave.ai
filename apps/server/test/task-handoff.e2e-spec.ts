import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createFamilyResponseSchema, familyMemberSummarySchema, familyTaskSchema } from '@dayweave/contracts';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { DrizzleMembersRepository } from '../src/modules/families/members/family-members.repository.js';
import { type FamilyHttpFixture, withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '春日小屋', displayName: '小雨' };

async function schedule({ app, owner, ownerId, otherId }: FamilyHttpFixture) {
  const { familyId, memberId } = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
  const invitations = app.get(FamilyInvitationsService);
  const { token } = await invitations.createInvitation(ownerId, familyId);
  const guest = await invitations.acceptInvitation(otherId, { token, displayName: '小满' });
  const base = `/api/families/${familyId}`;
  const tasks = base + '/tasks';
  const saved = await owner('POST', tasks, {
    title: '接孩子', category: '孩子', date: '2028-02-29', steps: ['带水杯'],
    weeklyCount: 2, rotation: [memberId, guest.memberId], submissionId: randomUUID(),
  });
  const [first, second] = familyTaskSchema.array().length(2).parse(saved.json());
  assert(first && second);
  const task = tasks + '/' + first.taskId;
  const url = task + '/handoff';
  const request = { action: 'request', version: 1, recipientId: guest.memberId };
  return { familyId, memberId, base, tasks, first, second, task, url, request };
}

it('restricts handoff actions to the current assignee and the intended household recipient', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { memberId, base, tasks, first, second, url, request } = await schedule(fixture);
    const foreign = createFamilyResponseSchema.parse((await owner('POST', '/api/families', home)).json());
    const child = await owner('POST', base + '/members', { displayName: '孩子' });
    const unlinked = familyMemberSummarySchema.parse(child.json());

    for (const invalid of [
      { action: 'request', version: 1 }, { ...request, version: 0 },
      { ...request, action: 'accept' }, { ...request, recipientId: 'bad' },
    ]) {
      expect((await owner('PATCH', url, invalid)).statusCode).toBe(400);
    }

    const cross = { ...request, recipientId: foreign.memberId };
    expect((await owner('PATCH', url, cross)).statusCode).toBe(404);
    expect((await owner('PATCH', url, { ...request, recipientId: unlinked.memberId })).statusCode).toBe(403);
    expect((await owner('PATCH', url, { ...request, recipientId: memberId })).statusCode).toBe(403);
    expect((await other('PATCH', url, { ...request, recipientId: memberId })).statusCode).toBe(403);
    const elsewhere = `/api/families/${foreign.familyId}/tasks/${first.taskId}/handoff`;
    expect((await owner('PATCH', elsewhere, { action: 'withdraw', version: 1 })).statusCode).toBe(404);
    const pending = await owner('PATCH', url, request);
    expect(pending.statusCode).toBe(200);
    const waiting = { ...first, version: 2, handoffTo: request.recipientId };
    expect(familyTaskSchema.parse(pending.json())).toEqual(waiting);
    expect((await other('GET', tasks)).json()).toEqual([waiting, second]);
    expect((await owner('PATCH', url, { ...request, version: 2 })).statusCode).toBe(409);
    expect((await owner('PATCH', url, { action: 'accept', version: 2 })).statusCode).toBe(403);
    expect((await other('PATCH', url, { action: 'withdraw', version: 2 })).statusCode).toBe(403);
    const rejected = await other('PATCH', url, { action: 'reject', version: 2 });
    expect(rejected.json()).toEqual({ ...first, version: 3 });

    // 同一对成员重发请求，旧页面不能代为确认新的这一次。
    expect((await owner('PATCH', url, { ...request, version: 3 })).statusCode).toBe(200);
    expect((await other('PATCH', url, { action: 'accept', version: 2 })).statusCode).toBe(409);
    const withdrawn = await owner('PATCH', url, { action: 'withdraw', version: 4 });
    expect(withdrawn.json()).toEqual({ ...first, version: 5 });
    expect((await owner('PATCH', url, { ...request, version: 5 })).statusCode).toBe(200);
    const accept = { action: 'accept', version: 6 };
    const accepted = { ...first, version: 7, assigneeId: request.recipientId };
    expect((await other('PATCH', url, accept)).json()).toEqual(accepted);
    expect((await other('PATCH', url, accept)).statusCode).toBe(409);
    expect((await owner('GET', tasks)).json()).toEqual([accepted, second]);
  }));

it.each(['edit', 'assignment', 'weekly time', 'trash', 'completion'])(
  'keeps the request on checklist progress but invalidates it on %s',
  (change) => withFamilyHttp(async (fixture) => {
    const { owner, other } = fixture;
    const { tasks, task, first, second, url, request } = await schedule(fixture);
    expect((await owner('PATCH', url, request)).statusCode).toBe(200);
    const step = first.steps?.[0];
    assert(step);
    const checked = await other('PATCH', task + '/steps/' + step.stepId, { done: true });
    expect(checked.json()).toMatchObject({ version: 2, handoffTo: request.recipientId });

    switch (change) {
      case 'edit':
        await owner('PATCH', task, { version: 2, date: first.date, time: '10:00' });
        break;
      case 'assignment':
        await owner('PATCH', task + '/assignee', { version: 2, assigneeId: null });
        break;
      case 'weekly time':
        await owner('PATCH', tasks + '/weekly-time', [{ taskId: first.taskId, version: 2, time: '17:00' }]);
        break;
      case 'trash':
        await owner('PATCH', task + '/trash', { version: 2, trashed: true });
        await owner('PATCH', task + '/trash', { version: 3, trashed: false });
        break;
      case 'completion':
        await owner('PATCH', task, { completed: true });
        expect((await owner('PATCH', url, { ...request, version: 3 })).statusCode).toBe(409);
        await owner('PATCH', task, { completed: false });
        break;
    }

    const list = familyTaskSchema.array().parse((await owner('GET', tasks)).json());
    expect(list[0]?.version).toBe(change === 'trash' ? 4 : 3);
    expect(list[0]?.handoffTo).toBeUndefined();
    expect(list[0]?.completed).toBe(false);
    expect(list[1]).toEqual(second);
    expect((await other('PATCH', url, { action: 'accept', version: 2 })).statusCode).toBe(409);
  }),
);

it('waits for departure and clears both directions without unassigning the remaining member', () =>
  withFamilyHttp(async (fixture) => {
    const { owner, other, db } = fixture;
    const { familyId, memberId, tasks, first, second, url, request } = await schedule(fixture);
    expect((await owner('PATCH', url, request)).statusCode).toBe(200);
    const reverse = tasks + '/' + second.taskId + '/handoff';
    expect((await other('PATCH', reverse, { ...request, recipientId: memberId })).statusCode).toBe(200);
    const [reader] = (await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    )).rows;
    assert(reader);

    await withMigrationDatabase('test', async (writer) => {
      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL search_path TO ${sql.identifier(reader.name)}`);
        await new DrizzleMembersRepository(tx).markRemoved(familyId, request.recipientId);
        const pending = other('PATCH', url, { action: 'accept', version: 2 });

        await vi.waitFor(async () => {
          const waiting = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${reader.pid}))`);
          expect(waiting.rowCount).toBe(1);
        });

        return { pending };
      });

      expect((await pending).statusCode).toBe(404);
    });

    expect((await owner('GET', tasks)).json()).toEqual([
      { ...first, version: 3 }, { ...second, version: 3, assigneeId: null },
    ]);
  }));
