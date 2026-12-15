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

  it('serves health on the .env port with a process override for HOST', async () => {
    const probe = createServer().listen(0, host);
    await once(probe, 'listening');
    const address = probe.address();
    await probe[Symbol.asyncDispose]();
    if (!address || typeof address === 'string')
      throw new Error('Expected TCP');

    writeFileSync(
      join(cwd, '.env'),
      `PORT=${address.port}\nHOST=\nLOG_LEVEL=warn\n`,
    );
    const server = spawn(process.execPath, ['main.js'], {
      cwd,
      env: { NODE_ENV: 'test', HOST: host },
    });
    let output = '';
    server.stdout.setEncoding('utf8').on('data', (line: string) => {
      output += line;
    });
    try {
      const response = await vi.waitFor(
        () => fetch(`http://${host}:${address.port}/api/health`),
        { timeout: 3000 },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: 'ok' });
    } finally {
      if (server.kill()) await once(server, 'exit');
    }
    expect(output).not.toContain('请求完成');
  });

  it('exits on an invalid override without printing the environment', () => {
    writeFileSync(join(cwd, '.env'), 'PORT=4000\n');
    const result = spawnSync(process.execPath, ['main.js'], {
      cwd,
      env: { HOST: host, PORT: '', OTHER: 'secret-probe' },
      encoding: 'utf8',
      timeout: 3000,
    });
    expect(result.status).toBe(1);
    const output = result.stdout + result.stderr;
    expect(output).toContain('Config validation error: PORT');
    expect(output).not.toContain('secret-probe');
  });
});
