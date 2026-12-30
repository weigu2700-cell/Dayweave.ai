import {
  acceptFamilyInvitationResponseSchema,
  createFamilyInvitationResponseSchema,
  createFamilyResponseSchema,
} from '@dayweave/contracts';
import { SessionsService } from '../src/modules/sessions/sessions.service.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '家', displayName: '家长' };
const accept = '/api/family-invitations/accept';
const join = (token: string) => ({ token, displayName: ' 小李 ' });

it('returns the secret once and consumes it only on a successful join', () =>
  withFamilyHttp(async ({ owner, other, ownerId, logs }) => {
    const family = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(family.json());
    const path = `/api/families/${familyId}/invitations`;
    const forgedInvite = await owner('POST', path, { userId: ownerId });
    expect(forgedInvite.statusCode).toBe(400);
    const created = await owner('POST', path);
    expect(created.statusCode).toBe(201);
    expect(created.headers['cache-control']).toBe('no-store');
    const { token, ...summary } = createFamilyInvitationResponseSchema.parse(
      created.json(),
    );

    const queryOnly = await other('POST', `${accept}?token=${token}`, {
      displayName: '小李',
    });
    expect(queryOnly.statusCode).toBe(400);
    const forged = await other('POST', accept, {
      ...join(token),
      userId: ownerId,
    });
    expect(forged.statusCode).toBe(400);
    const conflict = await owner('POST', accept, join(token));
    expect(conflict.statusCode).toBe(409);
    expect(conflict.body).not.toContain(token);
    const active = await owner('GET', path);
    expect(active.statusCode).toBe(200);
    expect(active.json()).toEqual([summary]);

    const accepted = await other('POST', accept, join(token));
    expect(accepted.statusCode).toBe(201);
    const member = acceptFamilyInvitationResponseSchema.parse(accepted.json());
    expect(member.familyId).toBe(familyId);
    const current = await other('GET', `/api/families/${familyId}`);
    expect(current.json()).toMatchObject({
      ...member,
      role: 'member',
      displayName: '小李',
    });
    expect((await owner('GET', path)).json()).toEqual([]);
    const replay = await other('POST', accept, join(token));
    expect(replay.statusCode).toBe(404);
    const output = logs.join('');
    expect(output).toContain(accept);
    expect(output).not.toContain(token);
  }));

it('restricts invitation management to the owner of the issuing family', () =>
  withFamilyHttp(async ({ owner, other }) => {
    async function createPath() {
      const created = await owner('POST', '/api/families', home);
      const { familyId } = createFamilyResponseSchema.parse(created.json());
      return `/api/families/${familyId}/invitations`;
    }

    const path = await createPath();
    const another = await createPath();
    const create = async () =>
      createFamilyInvitationResponseSchema.parse(
        (await owner('POST', path)).json(),
      );
    const { token, invitationId } = await create();
    const item = `${path}/${invitationId}`;

    async function denied(status: number) {
      expect((await other('GET', path)).statusCode).toBe(status);
      expect((await other('POST', path)).statusCode).toBe(status);
      expect((await other('DELETE', item)).statusCode).toBe(status);
    }

    await denied(404);
    const invite = await create();
    const accepted = await other('POST', accept, join(invite.token));
    expect(accepted.statusCode).toBe(201);
    await denied(403);
    const foreign = await owner('DELETE', `${another}/${invitationId}`);
    expect(foreign.statusCode).toBe(404);
    const forgedRevoke = await owner('DELETE', item, { token });
    expect(forgedRevoke.statusCode).toBe(400);
    const revoked = await owner('DELETE', item);
    expect(revoked.statusCode).toBe(204);
    expect(revoked.body).toBe('');
    expect((await owner('DELETE', item)).statusCode).toBe(404);
    const attempt = await other('POST', accept, join(token));
    expect(attempt.statusCode).toBe(404);
  }));

it('requires a session even when the caller knows the invitation secret', () =>
  withFamilyHttp(async ({ app, owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const path = `/api/families/${familyId}/invitations`;
    const { invitationId, token } = createFamilyInvitationResponseSchema.parse(
      (await owner('POST', path)).json(),
    );

    for (const request of [
      { method: 'GET', url: path },
      { method: 'POST', url: path },
      { method: 'DELETE', url: `${path}/${invitationId}` },
      { method: 'POST', url: accept, payload: join(token) },
    ] as const) {
      const response = await app.inject(request);
      expect(response.statusCode).toBe(401);
      expect(response.headers['www-authenticate']).toBe('Bearer');
    }
  }));

it('allows accepting invitations only from trusted browser origins', () =>
  withFamilyHttp(async ({ app, owner, other, otherId }) => {
    const family = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(family.json());
    const path = `/api/families/${familyId}/invitations`;
    const created = await owner('POST', path);
    const { token } = createFamilyInvitationResponseSchema.parse(
      created.json(),
    );
    const origin = 'http://localhost:3000';

    for (const [url, method] of [
      [path, 'GET'],
      [path, 'POST'],
      [path + '/id', 'DELETE'],
      [accept, 'POST'],
    ] as const) {
      const allowed = await app.inject({
        method: 'OPTIONS',
        url,
        headers: { origin, 'access-control-request-method': method },
      });
      expect(allowed.headers['access-control-allow-origin']).toBe(origin);
      expect(allowed.headers['access-control-allow-headers']).toContain(
        'Authorization',
      );
    }

    const session = await app.get(SessionsService).issue(otherId);
    const denied = await app.inject({
      method: 'POST',
      url: accept,
      headers: {
        origin: 'https://other.example.test',
        authorization: `Bearer ${session.token}`,
      },
      payload: join(token),
    });
    expect(denied.statusCode).toBe(403);
    expect((await other('POST', accept, join(token))).statusCode).toBe(201);
  }));
