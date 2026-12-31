import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

describe('Server startup', () => {
  const host = '127.0.0.1';
  let cwd: string;

  beforeAll(() => {
    // E2E runs before the production build. Isolate the output and .env from developers.
    cwd = mkdtempSync('startup-');
    execFileSync(process.execPath, [
      fileURLToPath(import.meta.resolve('typescript/bin/tsc')),
      '-p',
      'tsconfig.build.json',
      '--incremental',
      'false',
      '--outDir',
      cwd,
    ]);
  });

  afterAll(() => rmSync(cwd, { recursive: true }));

  const modes = ['development', 'test', 'production'];

  it.each(modes)('serves health with %s defaults', async (mode) => {
    const probe = createServer().listen(0, host);
    await once(probe, 'listening');
    const address = probe.address();
    await probe[Symbol.asyncDispose]();

    if (!address || typeof address === 'string') {
      throw new Error('Expected TCP');
    }

    writeFileSync(
      join(cwd, '.env'),
      `PORT=${address.port}\nHOST=\nLOG_LEVEL=warn\n`,
    );
    const server = spawn(process.execPath, ['main.js'], {
      cwd,
      env: {
        NODE_ENV: mode,
        HOST: host,
        DATABASE_URL: process.env.DATABASE_URL,
      },
    });
    let output = '';

    server.stdout.setEncoding('utf8').on('data', (line: string) => {
      output += line;
    });

    try {
      const origin = 'http://localhost:3000';
      const url = `http://${host}:${address.port}/api/health`;
      const response = await vi.waitFor(
        () => fetch(url, { headers: { origin } }),
        { timeout: 3000 },
      );
      expect(response.status).toBe(200);
      const codeUrl = new URL('/api/auth/email/code', url);
      const login = await fetch(codeUrl, { method: 'POST' });
      expect(login.status).toBe(404);
      expect((await fetch(new URL('/api/families', url))).status).toBe(404);
      const sessionUrl = new URL('/api/auth/session', url);
      expect((await fetch(sessionUrl)).status).toBe(404);
      expect(await response.json()).toEqual({ status: 'ok' });
      expect(response.headers.get('access-control-allow-origin')).toBe(
        mode === 'development' ? origin : null,
      );
      expect(response.headers.has('strict-transport-security')).toBe(
        mode === 'production',
      );
    } finally {
      if (server.kill()) {
        await once(server, 'exit');
      }
    }

    // warn 应过滤健康检查和启动通知，保留三个未开放接口的 404。
    const entries = output
      .trim()
      .split('\n')
      .map((line): unknown => JSON.parse(line));
    expect(entries).toHaveLength(3);

    for (const entry of entries) {
      expect(entry).toMatchObject({ level: 40, statusCode: 404 });
    }
  });

  it('exits on an invalid override without printing the environment', () => {
    writeFileSync(join(cwd, '.env'), 'PORT=4000\n');
    const result = spawnSync(process.execPath, ['main.js'], {
      cwd,
      env: {
        HOST: host,
        PORT: '',
        OTHER: 'secret-probe',
        DATABASE_URL: process.env.DATABASE_URL,
      },
      encoding: 'utf8',
      timeout: 3000,
    });
    expect(result.status).toBe(1);
    const output = result.stdout + result.stderr;
    expect(JSON.parse(output)).toMatchObject({
      level: 60,
      msg: 'Config validation error: PORT',
    });
    expect(output).not.toContain('secret-probe');
  });

  it('fails before listening without exposing connection details', () => {
    const result = spawnSync(process.execPath, ['main.js'], {
      cwd,
      env: {
        HOST: host,
        DATABASE_URL: 'postgres://probe:secret-probe@127.0.0.1:1/unavailable',
      },
      encoding: 'utf8',
      timeout: 8000,
    });
    expect(result.status).toBe(1);
    const output = result.stdout + result.stderr;
    expect(JSON.parse(output)).toMatchObject({
      level: 60,
      msg: '数据库连接检查失败',
    });
    expect(output).not.toMatch(/secret-probe|ECONNREFUSED|postgres:\/\//);
  });
});
