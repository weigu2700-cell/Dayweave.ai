import { createFamilyResponseSchema, familyChangeSchema } from '@dayweave/contracts';
import { FamilyChanges } from '../src/modules/families/core/family-changes.js';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
import { withFamilyHttp } from './fixtures/family-http.js';

it('按家庭唤醒，写入失败不通知，等待中撤销的会话和成员不能读取游标', () =>
  withFamilyHttp(async ({ app, owner, ownerId, other, otherId }) => {
    const create = async () => {
      const res = await owner('POST', '/api/families', { name: '家', displayName: '雨' });
      return createFamilyResponseSchema.parse(res.json()).familyId;
    };

    const id = await create();
    const path = '/api/families/' + id;
    const url = path + '/changes';
    const read = async () => familyChangeSchema.parse((await owner('GET', url)).json());
    expect((await other('GET', url)).statusCode).toBe(404);
    const invitations = app.get(FamilyInvitationsService);
    const { token } = await invitations.createInvitation(ownerId, id);
    const { memberId } = await invitations.acceptInvitation(otherId, { token, displayName: '风' });
    const before = await read();
    const draft = { title: '阅读', date: null, category: '其他' };
    await owner('POST', '/api/families/' + await create() + '/tasks', draft);
    await owner('POST', path + '/tasks', { ...draft, title: '' });
    expect(await read()).toEqual(before);

    const wait = vi.spyOn(app.get(FamilyChanges), 'wait');
    const pending = other('GET', url + '?after=' + before.revision).then((response) => response);
    await vi.waitFor(() => expect(wait).toHaveBeenCalledTimes(1));
    expect((await owner('POST', path + '/tasks', draft)).statusCode).toBe(201);
    const response = await pending;
    expect(response.headers['cache-control']).toBe('no-store');
    const after = await read();
    expect(after).not.toEqual(before);
    expect(response.json()).toEqual(after);

    const cursor = url + '?after=' + after.revision;
    const revoked = other('GET', cursor).then((response) => response);
    const expired = owner('GET', cursor).then((response) => response);
    await vi.waitFor(() => expect(wait).toHaveBeenCalledTimes(3));
    expect((await owner('DELETE', '/api/auth/session')).statusCode).toBe(204);
    expect((await other('POST', path + '/members/' + memberId + '/leave')).statusCode).toBe(204);
    expect((await revoked).statusCode).toBe(404);
    expect((await expired).statusCode).toBe(401);
  }));
