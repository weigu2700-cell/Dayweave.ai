import { randomUUID } from 'node:crypto';
import { withFamilyHttp } from './fixtures/family-http.js';

const url = '/api/personal-goals';
const draft = { goalId: randomUUID(), title: '学习意大利语', deadline: '2028-02-29', estimatedMinutes: 180 };
const target = url + '/' + draft.goalId;
const progress = { version: 1, completedMinutes: 195 };

it('isolates goals by session and rejects forged or invalid values', () =>
  withFamilyHttp(async ({ app, owner, other, otherId, logs }) => {
    const anonymous = await app.inject({ method: 'GET', url });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.headers['cache-control']).toBe('no-store');
    expect((await app.inject({ method: 'PATCH', url: target, payload: progress })).statusCode).toBe(401);

    for (const invalid of [{ userId: otherId }, { deadline: '2027-02-29' }, { title: ' ' }, { estimatedMinutes: 0 }]) {
      expect((await owner('POST', url, { ...draft, ...invalid })).statusCode).toBe(400);
    }

    expect((await owner('POST', url, draft)).statusCode).toBe(201);
    expect((await other('GET', url)).json()).toEqual([]);
    expect((await other('PATCH', target, progress)).statusCode).toBe(404);

    for (const completedMinutes of [-1, 0.5, 2147483648]) {
      expect((await owner('PATCH', target, { ...progress, completedMinutes })).statusCode).toBe(400);
    }

    expect((await owner('GET', url)).json()).toEqual([{ ...draft, version: 1, completedMinutes: 0 }]);
    expect(logs.map((line): unknown => JSON.parse(line))).toContainEqual(
      expect.objectContaining({ route: url, statusCode: 201 }),
    );
    expect(logs.join('')).not.toContain(draft.goalId);
    expect(JSON.stringify(logs)).not.toContain(draft.title);
  }),
);

it('deduplicates creation, serializes simultaneous corrections and preserves actual minutes', () =>
  withFamilyHttp(async ({ owner }) => {
    await Promise.all([owner('POST', url, draft), owner('POST', url, draft)]);
    const writes = await Promise.all([owner('PATCH', target, progress), owner('PATCH', target, progress)]);
    expect(writes.map((r) => r.statusCode).sort((a, b) => a - b)).toEqual([200, 409]);
    const saved = { ...draft, version: 2, completedMinutes: 195 };
    expect((await owner('POST', url, draft)).json()).toEqual(saved);
    expect((await owner('POST', url, { ...draft, deadline: null })).statusCode).toBe(409);
    expect((await owner('GET', url)).json()).toEqual([saved]);
    expect((await owner('PATCH', target, { version: 2, completedMinutes: 60 })).json())
      .toEqual({ ...saved, version: 3, completedMinutes: 60 });
  }),
);
