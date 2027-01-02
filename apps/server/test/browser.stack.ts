import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { ConfigService } from '@nestjs/config';
import { type LocalAuthFixture, withLocalAuth } from './fixtures/local-auth.js';

async function runStack(fixtures: LocalAuthFixture[]) {
  const { PATH, HOME, TMPDIR, CI, DAYWEAVE_CLIENT } = process.env;
  const env: NodeJS.ProcessEnv = { PATH, HOME, TMPDIR, CI, DAYWEAVE_CLIENT };

  for (const [index, { app, inbox }] of fixtures.entries()) {
    // 固定验证模型不可用时的手填流程，不调用开发机的模型服务。
    app.get(ConfigService).set('LOCAL_AI_MODEL', '');
    await app.listen(0, '127.0.0.1');
    env[`STACK_API_${index}`] = await app.getUrl();
    env[`STACK_INBOX_${index}`] = inbox;
  }

  const args = [
    'run',
    'playwright',
    'test',
    '--config',
    'test/playwright.stack.config.ts',
    '--workers',
    String(fixtures.length),
  ];
  const child = spawn('bun', args, { cwd: '../web', stdio: 'inherit', env });
  const [exitCode] = await once(child, 'close');
  expect(exitCode).toBe(0);
}

// 每个 worker 独占数据库连接、临时 schema 和收件箱，避免并发事务互相影响。
it('runs Playwright against isolated HTTP applications', () =>
  withLocalAuth((first) => {
    if (process.env.DAYWEAVE_CLIENT === 'electron') {
      return runStack([first]);
    }

    return withLocalAuth((second) => runStack([first, second]));
  }));
