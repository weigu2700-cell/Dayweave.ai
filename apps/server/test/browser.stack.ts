import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { withLocalAuth } from './fixtures/local-auth.js';

it('runs Playwright against the isolated HTTP application', () =>
  withLocalAuth(async ({ app, inbox }) => {
    await app.listen(0, '127.0.0.1');
    const api = await app.getUrl();
    const { PATH, HOME, TMPDIR, CI } = process.env;
    const args = ['run', 'playwright', 'test', '--config', 'playwright.stack.config.ts'];
    const child = spawn('bun', args, {
      cwd: '../web',
      stdio: 'inherit',
      env: { PATH, HOME, TMPDIR, CI, STACK_API: api, STACK_INBOX: inbox },
    });
    const [exitCode] = await once(child, 'close');
    expect(exitCode).toBe(0);
  }));
