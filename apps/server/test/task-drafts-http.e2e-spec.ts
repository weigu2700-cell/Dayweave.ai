import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import { text } from 'node:stream/consumers';
import { createFamilyResponseSchema } from '@dayweave/contracts';
import { ConfigService } from '@nestjs/config';
import { FamilyInvitationsService } from '../src/modules/families/invitations/family-invitations.service.js';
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

it('grounds the draft in the supplied day, clock and destination without saving', () =>
  withFamilyHttp(async ({ owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const family = '/api/families/' + familyId;
    const today = '2026-12-30';

    for (const [text, date, time] of [
      ['明天下午四点去超市买桃子', '2026-12-31', '16:00'],
      ['后天晚上七点半去超市买桃子', '2027-01-01', '19:30'],
      ['周六9:05去超市买桃子', '2027-01-02', '09:05'],
      ['下周日去超市买桃子', '2027-01-10', null],
      ['2027年1月8日去超市买桃子', '2027-01-08', null],
      ['明天去超市买一点桃子', '2026-12-31', null],
      ['周末下午三点去超市买桃子', null, null],
      ['去超市买桃子', null, null],
    ]) {
      content = JSON.stringify({ ...draft, time: '14:00' });
      const response = await owner('POST', family + '/task-drafts', { text, today });
      expect(response.statusCode).toBe(201);
      expect(response.json()).toEqual({ ...draft, title: '去超市买桃子', date, time });
    }

    expect((await owner('GET', family + '/tasks')).json()).toEqual([]);
  }));

it('grounds a yearless calendar date in the supplied local day for drafts and adjustments', () =>
  withFamilyHttp(async ({ owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const url = '/api/families/' + familyId + '/task-drafts';

    for (const [today, day, suggested, date] of [
      ['2026-12-30', '1月2日', '2026-01-02', '2027-01-02'],
      ['2026-12-30', '12月30号', null, '2026-12-30'],
      ['2026-12-30', '12月31日', '2029-12-31', '2026-12-31'],
      ['2027-12-31', '2月29日', null, '2028-02-29'],
      ['2026-12-30', '2月30日', null, null],
      ['2026-12-30', '1月2日或1月3日', null, null],
      ['9999-12-31', '1月1日', null, null],
      ['2026-12-30', '2026年1月2日', null, '2026-01-02'],
    ] as const) {
      const schedule = { date: suggested, time: null };
      const expected = { date, time: date ? '10:00' : null };
      const text = day + '10:00';
      content = JSON.stringify({ ...draft, ...schedule });
      const result = await owner('POST', url, { today, text: text + '买桃子' });
      expect(result.statusCode).toBe(201);
      expect(result.json()).toEqual({ ...draft, ...expected });

      content = JSON.stringify(schedule);
      const adjustment = await owner('POST', url, { today, text: '改到' + text, kind: 'adjust' });
      expect(adjustment.statusCode).toBe(201);
      expect(adjustment.json()).toEqual(expected);
    }
  }));

it('distinguishes a second date from a numbered destination after the first date', () =>
  withFamilyHttp(async ({ owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const url = '/api/families/' + familyId + '/task-drafts';
    const today = '2026-12-30';

    for (const [text, date] of [
      ['1月2日到3号楼取快递', '2027-01-02'],
      ['1月2号到2号航站楼接机', '2027-01-02'],
      ['1月2日或者1月3日买桃子', null],
      ['1月2日-1月5日出游', null],
      ['1月2日到5日出游', null],
      ['1月2号或3号买桃子', null],
      ['1月2日上午10点或3日下午2点买牛奶', null],
      ['1月2日，或3日买牛奶', null],
      ['1月2日上午10点到3号楼取快递', '2027-01-02'],
    ] as const) {
      content = JSON.stringify({ ...draft, title: text, date: null });
      const result = await owner('POST', url, { today, text });
      expect(result.statusCode).toBe(201);
      expect(result.json()).toMatchObject({ date });
    }
  }));

it('preserves details and never treats quantities as dates or clocks', () =>
  withFamilyHttp(async ({ owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());

    for (const [text, title, date, time, expected] of [
      ['周末去湖边野餐，带风筝和折叠椅', '野餐，带风筝和折叠椅', null, null, '去湖边野餐，带风筝和折叠椅'],
      ['明天上午九点二十去邮局寄包裹', '寄包裹', draft.date, '09:20', '去邮局寄包裹'],
      ['明天上午九点二十取快递', '取快递', draft.date, '09:20', '取快递'],
      ['明天买一点牛奶，下午四点取', '买一点牛奶', draft.date, '16:00', '买一点牛奶'],
      ['明天下午四点零五分取快递', '取快递', draft.date, '16:05', '取快递'],
      ['明天在下午四点去超市买牛奶', '去超市买牛奶', draft.date, '16:00', '去超市买牛奶'],
      ['周末带孩子去一号公园散步', '去一号公园散步', null, null, '去一号公园散步'],
      ['明天下午四点十五分取快递', '取快递', draft.date, '16:15', '取快递'],
      ['周末去图书馆借3-5本书', '去图书馆借3-5本书', null, null, '去图书馆借3-5本书'],
    ]) {
      content = JSON.stringify({ ...draft, title, time });
      const body = { ...input, text };
      const result = await owner('POST', '/api/families/' + familyId + '/task-drafts', body);
      expect(result.json()).toEqual({ ...draft, title: expected, date, time });
    }
  }));

it('keeps only submitted checklist items and never publishes a draft', () =>
  withFamilyHttp(async ({ owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const family = '/api/families/' + familyId;
    const text = '明天去超市买桃子和酸奶';
    content = JSON.stringify({ ...draft, steps: [' 桃子 ', '面包', '酸奶'] });
    const response = await owner('POST', family + '/task-drafts', { ...input, text });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({
      ...draft, title: '去超市买桃子', steps: ['桃子', '酸奶'],
    });
    expect((await owner('GET', family + '/tasks')).json()).toEqual([]);
    expect(calls[0]?.body).not.toContain(home.displayName);
  }));

it('omits a single step repeated in the title but retains additional and multiple items', () =>
  withFamilyHttp(async ({ owner }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const url = '/api/families/' + familyId + '/task-drafts';

    for (const [text, title, steps, expected, finalTitle = title] of [
      ['明天去幼儿园接阿满', '去幼儿园接阿满', ['阿满'], undefined],
      ['明天去幼儿园接阿满', '接阿满', ['幼儿园'], undefined, '去幼儿园接阿满'],
      ['明天买牛奶', '买牛奶', ['牛奶', '鸡蛋'], undefined],
      ['明天去接阿满，带雨伞', '去接阿满', ['雨伞'], ['雨伞']],
      ['明天买牛奶和鸡蛋', '买牛奶和鸡蛋', ['牛奶', '鸡蛋'], ['牛奶', '鸡蛋']],
    ] as const) {
      content = JSON.stringify({ ...draft, title, steps });
      const result = await owner('POST', url, { ...input, text });
      expect(result.statusCode).toBe(201);
      expect(result.json()).toEqual({ ...draft, title: finalTitle, steps: expected });
    }
  }));

it('never follows redirects or publishes invalid or unavailable model results', () =>
  withFamilyHttp(async ({ app, owner, logs }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const family = `/api/families/${familyId}`;
    const generate = () => owner('POST', family + '/task-drafts', input);

    for (const [code, value] of [
      [200, '无效输出'], [200, JSON.stringify({ ...draft, completed: true })],
      [200, JSON.stringify({ ...draft, time: '24:01' })],
      [200, JSON.stringify({ ...draft, date: null, time: 'null' })],
      [200, JSON.stringify({ ...draft, date: null, time: '12:00' })],
      [200, JSON.stringify({ ...draft, assigneeId: familyId })],
      [200, JSON.stringify({ ...draft, steps: [{ title: '桃子', done: true }] })],
      [200, JSON.stringify({ ...draft, steps: Array<string>(21).fill('桃子') })],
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
    expect(calls).toHaveLength(11);
    expect((await owner('GET', family + '/tasks')).json()).toEqual([]);
  }));

it('suggests only an explicit new day or clock without reading task details or saving', () =>
  withFamilyHttp(async ({ owner, other }) => {
    const created = await owner('POST', '/api/families', home);
    const { familyId } = createFamilyResponseSchema.parse(created.json());
    const family = '/api/families/' + familyId;
    const url = family + '/task-drafts';
    const adjust = { kind: 'adjust', today: input.today, text: '改到明天下午四点，交给小林' };
    expect((await other('POST', url, adjust)).statusCode).toBe(404);
    expect((await owner('POST', url, { ...adjust, title: '接孩子' })).statusCode).toBe(400);
    expect(calls).toHaveLength(0);

    content = JSON.stringify({ date: input.today, time: '13:30' });

    for (const [text, date, time] of [
      [adjust.text, '2028-02-29', '16:00'],
      ['改到下午三点半', null, '15:30'],
      ['改到大后天', '2028-03-02', null],
      ['改到明天中午十二点，交给小林', '2028-02-29', '12:00'],
      ['改到明晚十二点', null, null],
      ['改到明天上午十点三四十分', null, null],
      ['改到周末下午四点', null, null],
      ['交给周一', null, null],
      ['改到明天或后天', null, null],
      ['不要改到明天', null, null],
      ['明天上午八点还是九点？', null, null],
    ]) {
      const result = await owner('POST', url, { ...adjust, text });
      expect(result.statusCode).toBe(201);
      expect(result.json()).toEqual({ date, time });
    }

    expect(calls[0]?.body).toContain(adjust.text);
    expect(calls[0]?.body).not.toContain(home.displayName);
    expect(calls[0]?.body).not.toContain(familyId);
    content = JSON.stringify({ date: null, time: null, assigneeId: familyId });
    expect((await owner('POST', url, adjust)).statusCode).toBe(503);
    expect((await owner('GET', family + '/tasks')).json()).toEqual([]);
  }));
