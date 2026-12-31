import assert from 'node:assert/strict';
import { createFamilyResponseSchema, familyNoteSchema } from '@dayweave/contracts';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { DrizzleNotesRepository } from '../src/modules/families/notes/family-notes.repository.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '春日小屋', displayName: '小雨' };

it('shares one note, detects stale edits after clearing and excludes former members', () =>
  withFamilyHttp(async ({ app, owner, other, ownerId, otherId, logs }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId, memberId } = createFamilyResponseSchema.parse(created.json());
    const path = `/api/families/${familyId}`;
    const url = path + '/note';
    const empty = { text: '', version: 0, editorMemberId: null };
    expect((await app.inject({ method: 'GET', url })).statusCode).toBe(401);
    expect((await other('GET', url)).statusCode).toBe(404);
    expect((await owner('GET', url)).json()).toEqual(empty);

    for (const change of [
      { version: 1.2 }, { version: -1 }, { editorMemberId: memberId },
      { text: '字'.repeat(501) }, { text: '\0' }, { text: '\ud800' },
    ]) {
      const denied = await owner('PATCH', url, { text: '', version: 0, ...change });
      expect(denied.statusCode).toBe(400);
    }

    const stale = await owner('PATCH', url, { text: '', version: 2_147_483_647 });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toEqual({
      type: 'about:blank',
      title: 'Conflict',
      status: 409,
      code: 'NOTE_VERSION_CONFLICT',
    });
    const invitations = app.get(FamilyInvitationsService);
    const { token } = await invitations.createInvitation(ownerId, familyId);
    const guest = await invitations.acceptInvitation(otherId, { token, displayName: '小满' });
    const text = '周末聚餐\n' + '🥟'.repeat(495);
    const result = await other('PATCH', url, { text, version: 0 });
    expect(result.headers['cache-control']).toBe('no-store');
    const note = familyNoteSchema.parse(result.json());
    expect(note).toEqual({ text, version: 1, editorMemberId: guest.memberId });
    expect((await owner('GET', url)).json()).toEqual(note);
    const clear = { text: '', version: 1 };
    const cleared = await owner('PATCH', url, clear);
    expect(cleared.json()).toEqual({ text: '', version: 2, editorMemberId: memberId });
    expect((await other('PATCH', url, clear)).statusCode).toBe(409);
    expect((await other('PATCH', url, { text, version: 0 })).statusCode).toBe(409);
    await other('POST', path + '/members/' + guest.memberId + '/leave');
    expect((await other('PATCH', url, { text, version: 2 })).statusCode).toBe(404);
    expect((await other('GET', url)).statusCode).toBe(404);
    expect((await owner('GET', url)).json()).toEqual(cleared.json());
    expect(logs.join('')).not.toContain('周末聚餐');
  }));

it('accepts only one writer per version across separate connections', () =>
  withFamilyHttp(async ({ db, owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId, memberId } = createFamilyResponseSchema.parse(created.json());
    const { rows: [schema] } = await db.execute<{ name: string }>(sql`select current_schema() as name`);
    assert(schema);

    await withMigrationDatabase('test', async (second) => {
      await second.execute(sql`set search_path to ${sql.identifier(schema.name)}`);
      const a = new DrizzleNotesRepository(db);
      const b = new DrizzleNotesRepository(second);

      for (const version of [0, 1]) {
        const results = await Promise.all([
          a.save(familyId, memberId, { text: '先去公园', version }),
          b.save(familyId, memberId, { text: '先去超市', version }),
        ]);
        const winners = results.filter(Boolean);
        expect(winners).toHaveLength(1);
        expect(await a.read(familyId)).toEqual(winners[0]);
      }
    });
  }));
