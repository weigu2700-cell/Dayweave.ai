import { fastify } from 'fastify';
import { runtimeLogger, startupFailure } from './server-logging.js';

it('filters Nest events by the Fastify level and discards raw exceptions', async () => {
  const lines: string[] = [];
  const server = fastify({
    logger: { level: 'error', stream: { write: (line) => lines.push(line) } },
  });
  const logger = runtimeLogger(server.log);

  try {
    logger.warn('private-warning');
    logger.error(new Error('private-error'), 'private-stack');
    server.log.level = 'silent';
    logger.error('private-silent');
    expect(lines).toHaveLength(1);
    expect(lines.join('')).not.toContain('private-');
    expect(JSON.parse(lines.join(''))).toMatchObject({
      level: 50,
      msg: '框架错误',
    });
  } finally {
    await server.close();
  }
});

it('reports a safe startup category without exception text', () => {
  const error = Object.assign(new Error('private-host'), {
    code: 'EADDRINUSE',
  });
  expect(startupFailure(error)).toBe('服务端口已被占用');
  expect(startupFailure(new Error('private-config'))).toBe('服务启动失败');
});
