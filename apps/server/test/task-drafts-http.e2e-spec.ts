import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import { text } from 'node:stream/consumers';
import { createFamilyResponseSchema } from '@dayweave/contracts';
import { ConfigService } from '@nestjs/config';
import { FamilyInvitationsService } from '../src/modules/families/family-invitations.service.js';
import { withFamilyHttp } from './fixtures/family-http.js';

const home = { name: '海棠居', displayName: '小树' };
const input = { text: '明天买桃子', today: '2028-02-28' };
const draft = { title: '买桃子', date: '2028-02-29', category: '采购' };
const calls: { path: string; headers: IncomingHttpHeaders; body: string }[] = [];
let status = 200;
let content = '';

const model = createServer(async (req, res) => {
  const path = `${req.method} ${req.url}`;
  calls.push({ path, headers: req.headers, body: await text(req) });
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Location', '/redirected');
  res.end(JSON.stringify({ choices: [{ message: { content } }] }));
});

beforeAll(async () => {
  model.listen(0, '127.0.0.1');
  await once(model, 'listening');
});

afterAll(() => model[Symbol.asyncDispose]());

beforeEach(() => {
  const address = model.address();
  assert(address && typeof address !== 'string');
  vi.stubEnv('LOCAL_AI_PORT', String(address.port));
  vi.stubEnv('LOCAL_AI_MODEL', 'test-model');
  calls.length = 0;
  status = 200;
  content = JSON.stringify(draft);
});

it('checks membership, origin and fields before sending only the draft input', () =>
  withFamilyHttp(async ({ app, owner, ownerId, other, otherId, logs }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const family = `/api/families/${familyId}`;
    const url = family + '/task-drafts';
    const origin = 'http://localhost:3000';
    const preflight = await app.inject({
      method: 'OPTIONS', url,
      headers: { origin, 'access-control-request-method': 'POST' },
    });
    expect(preflight.headers['access-control-allow-origin']).toBe(origin);
    const request = { method: 'POST', url, payload: input } as const;
    expect((await app.inject(request)).statusCode).toBe(401);
    const headers = { origin: 'https://foreign.test' };
    expect((await app.inject({ ...request, headers })).statusCode).toBe(403);
    expect((await other('POST', url, input)).statusCode).toBe(404);

    for (const fields of [
      { text: '  ' }, { text: '字'.repeat(501) }, { today: '2027-02-29' }, { ownerId },
    ]) {
      expect((await owner('POST', url, { ...input, ...fields })).statusCode).toBe(400);
    }

    expect(calls).toHaveLength(0);
    const invitations = app.get(FamilyInvitationsService);
    const { token } = await invitations.createInvitation(ownerId, familyId);
    await invitations.acceptInvitation(otherId, { token, displayName: '小叶' });
    const result = await other('POST', url, input);
    expect(result.statusCode).toBe(201);
    expect(result.headers['cache-control']).toBe('no-store');
    expect(result.json()).toEqual(draft);
    expect((await owner('GET', family + '/tasks')).json()).toEqual([]);
    expect(calls).toHaveLength(1);
    const [call] = calls;
    assert(call);
    expect(call.path).toBe('POST /v1/chat/completions');
    expect(call.body).toContain('周二 2028-02-29');
    expect(call.headers.authorization).toBeUndefined();
    expect(JSON.parse(call.body)).toMatchObject({
      model: 'test-model',
      messages: [
        { role: 'system', content: expect.stringContaining(input.today) },
        { role: 'user', content: input.text },
      ],
    });

    for (const privateValue of [ownerId, otherId, familyId, '小叶', home.name, home.displayName, token]) {
      expect(call.body).not.toContain(privateValue);
    }

    expect(logs.join('')).toContain('/task-drafts');
    expect(logs.join('')).not.toContain(draft.title);
  }));

it('never follows redirects or publishes invalid or unavailable model results', () =>
  withFamilyHttp(async ({ app, owner, logs }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const family = `/api/families/${familyId}`;
    const generate = () => owner('POST', family + '/task-drafts', input);

    for (const [code, value] of [
      [200, '无效输出'], [200, JSON.stringify({ ...draft, completed: true })],
      [200, JSON.stringify(draft).padEnd(65_537)],
      [302, JSON.stringify(draft)], [500, JSON.stringify(draft)],
    ] as const) {
      status = code;
      content = value;
      const result = await generate();
      expect(result.statusCode).toBe(503);
      expect(result.body + logs.join('')).not.toMatch(/无效输出|买桃子/);
    }

    app.get(ConfigService).set('LOCAL_AI_MODEL', '');
    expect((await generate()).statusCode).toBe(503);
    expect(calls).toHaveLength(5);
    expect((await owner('GET', family + '/tasks')).json()).toEqual([]);
  }));
