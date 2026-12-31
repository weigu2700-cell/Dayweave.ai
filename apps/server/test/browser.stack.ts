import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { ConfigService } from '@nestjs/config';
import { withLocalAuth } from './fixtures/local-auth.js';

it('runs Playwright against the isolated HTTP application', () =>
  withLocalAuth(async ({ app, inbox }) => {
    // 固定验证模型不可用时的手填流程，不调用开发机的模型服务。
    app.get(ConfigService).set('LOCAL_AI_MODEL', '');
    await app.listen(0, '127.0.0.1');
    const api = await app.getUrl();
    const { PATH, HOME, TMPDIR, CI } = process.env;
    const args = ['run', 'playwright', 'test', '--config', 'test/playwright.stack.config.ts'];
    const child = spawn('bun', args, {
      cwd: '../web',
      stdio: 'inherit',
      env: { PATH, HOME, TMPDIR, CI, STACK_API: api, STACK_INBOX: inbox },
    });
    const [exitCode] = await once(child, 'close');
    expect(exitCode).toBe(0);
  }));
