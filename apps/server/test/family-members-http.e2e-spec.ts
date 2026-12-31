import {
  createFamilyResponseSchema,
  familyMemberSummarySchema,
} from '@dayweave/contracts';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { SessionsService } from '../src/modules/sessions/sessions.service.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '甲家', displayName: '家长' };

it('allows the owner to manage unlinked members without exposing account IDs', () =>
  withFamilyHttp(async ({ app, owner, other, otherId }) => {
    const created = await owner('POST', '/api/families', home);
    expect(created.statusCode).toBe(201);
    const { familyId, memberId } = createFamilyResponseSchema.parse(
      created.json(),
    );
    const members = `/api/families/${familyId}/members`;
    const input = { displayName: ' 孩子 ' };

    for (const request of [
      { method: 'GET', url: members },
      { method: 'POST', url: members, payload: input },
      { method: 'PATCH', url: `${members}/${memberId}`, payload: input },
      { method: 'DELETE', url: `${members}/${memberId}` },
      { method: 'POST', url: `${members}/${memberId}/leave` },
    ] as const) {
      const anonymous = await app.inject(request);
      expect(anonymous.statusCode).toBe(401);
      expect(anonymous.headers['www-authenticate']).toBe('Bearer');
    }

    expect((await other('GET', members)).statusCode).toBe(404);
    const forged = await owner('POST', members, { ...input, userId: otherId });
    expect(forged.statusCode).toBe(400);
    const added = await owner('POST', members, input);
    expect(added.statusCode).toBe(201);
    const child = familyMemberSummarySchema.parse(added.json());
    expect(child).toMatchObject({
      displayName: '孩子',
      role: 'member',
      hasAccount: false,
    });

    const target = `${members}/${child.memberId}`;
    const invalid = await owner('PATCH', target, { displayName: '   ' });
    expect(invalid.statusCode).toBe(400);
    const changed = await owner('PATCH', target, { displayName: '小明' });
    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toEqual({ ...child, displayName: '小明' });
    const list = await owner('GET', members);
    expect(list.statusCode).toBe(200);
    expect(list.headers['cache-control']).toBe('no-store');
    expect(list.json()).toEqual([
      { memberId, displayName: '家长', role: 'owner', hasAccount: true },
      changed.json(),
    ]);

    const forbidden = await owner('POST', `${members}/${memberId}/leave`);
    expect(forbidden.statusCode).toBe(403);
    const forgedRemoval = await owner('DELETE', target, { userId: otherId });
    expect(forgedRemoval.statusCode).toBe(400);
    const removed = await owner('DELETE', target);
    expect(removed.statusCode).toBe(204);
    expect(removed.body).toBe('');
    expect((await owner('DELETE', target)).statusCode).toBe(404);
    expect((await owner('GET', members)).json()).toHaveLength(1);
  }));

it('binds editing and leaving to the current account and membership', () =>
  withFamilyHttp(async ({ app, owner, ownerId, other, otherId }) => {
    const created = await owner('POST', '/api/families', home);
    expect(created.statusCode).toBe(201);
    const { familyId, memberId } = createFamilyResponseSchema.parse(
      created.json(),
    );
    const members = `/api/families/${familyId}/members`;
    const invitations = app.get(FamilyInvitationsService);

    async function join() {
      const { token } = await invitations.createInvitation(ownerId, familyId);
      return invitations.acceptInvitation(otherId, {
        token,
        displayName: '乙',
      });
    }

    const first = await join();
    const target = `${members}/${first.memberId}`;
    const rename = { displayName: '新称呼' };
    expect((await other('POST', members, rename)).statusCode).toBe(403);
    expect((await owner('PATCH', target, rename)).statusCode).toBe(403);
    expect((await other('DELETE', target)).statusCode).toBe(403);
    const spoof = await other('PATCH', target, { ...rename, role: 'owner' });
    expect(spoof.statusCode).toBe(400);
    const changed = await other('PATCH', target, rename);
    expect(changed.statusCode).toBe(200);
    expect(changed.json()).toEqual({
      memberId: first.memberId,
      displayName: '新称呼',
      role: 'member',
      hasAccount: true,
    });

    const wrong = await other('POST', `${members}/${memberId}/leave`);
    expect(wrong.statusCode).toBe(404);
    const delegated = await owner('POST', `${target}/leave`);
    expect(delegated.statusCode).toBe(404);
    const forgedLeave = await other('POST', `${target}/leave`, {
      userId: ownerId,
    });
    expect(forgedLeave.statusCode).toBe(400);
    const session = await app.get(SessionsService).issue(otherId);
    const foreign = await app.inject({
      method: 'POST',
      url: `${target}/leave`,
      headers: {
        authorization: `Bearer ${session.token}`,
        origin: 'https://other.example.test',
      },
    });
    expect(foreign.statusCode).toBe(403);
    expect((await other('GET', members)).statusCode).toBe(200);
    const leave = () => other('POST', `${target}/leave`);
    const left = await leave();
    expect(left.statusCode).toBe(204);
    expect(left.body).toBe('');
    expect((await other('GET', members)).statusCode).toBe(404);

    const current = await join();
    expect(current.memberId).not.toBe(first.memberId);
    expect((await leave()).statusCode).toBe(404);
    const list = await other('GET', members);
    expect(list.statusCode).toBe(200);
    expect(list.json()).toContainEqual({
      memberId: current.memberId,
      displayName: '乙',
      role: 'member',
      hasAccount: true,
    });
  }));

it('allows member writes from the configured web origin only on their routes', () =>
  withFamilyHttp(async ({ app }) => {
    const origin = 'http://localhost:3000';
    const member = '/api/families/id/members/target';
    const leave = await app.inject({
      method: 'OPTIONS',
      url: member + '/leave',
      headers: { origin, 'access-control-request-method': 'POST' },
    });
    expect(leave.headers['access-control-allow-origin']).toBe(origin);
    expect(leave.headers['access-control-allow-headers']).toContain(
      'Authorization',
    );

    for (const method of ['PATCH', 'DELETE']) {
      const headers = { origin, 'access-control-request-method': method };
      const allowed = await app.inject({
        method: 'OPTIONS',
        url: member,
        headers,
      });
      expect(allowed.headers['access-control-allow-origin']).toBe(origin);
      expect(allowed.headers['access-control-allow-headers']).toContain(
        'Authorization',
      );
      const denied = await app.inject({
        method: 'OPTIONS',
        url: member + '/leave',
        headers,
      });
      expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    }
  }));
