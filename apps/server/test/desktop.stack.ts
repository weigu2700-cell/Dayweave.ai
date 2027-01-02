import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { ConfigService } from '@nestjs/config';
import { withLocalAuth } from './fixtures/local-auth.js';

it('在隔离数据库上验证 Chrome 和 Electron 双向同步', () =>
  withLocalAuth(async ({ app, inbox }) => {
    app.get(ConfigService).set('LOCAL_AI_MODEL', '');
    await app.listen(0, '127.0.0.1');
    const { PATH, HOME, TMPDIR, CI } = process.env;
    const args = [
      'run',
      'playwright',
      'test',
      '--config',
      'test/playwright.desktop.config.ts',
    ];
    // 仅传本轮临时地址和收件箱，数据库配置不进入客户端进程。
    const child = spawn('bun', args, {
      cwd: '../web',
      stdio: 'inherit',
      env: {
        PATH, HOME, TMPDIR, CI,
        PLAYWRIGHT_NO_COPY_PROMPT: '1',
        STACK_API: await app.getUrl(),
        STACK_INBOX: inbox,
      },
    });
    const [exitCode] = await once(child, 'close');
    expect(exitCode).toBe(0);
  }));
