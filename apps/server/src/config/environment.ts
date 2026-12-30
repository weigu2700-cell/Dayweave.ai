import { z } from 'zod';

const origin = z
  .string()
  .trim()
  .refine((value) => {
    const url = URL.parse(value);
    return (
      url !== null &&
      ['http:', 'https:'].includes(url.protocol) &&
      !value.includes('*') &&
      url.origin === value
    );
  }, 'Expected an exact HTTP(S) origin');

const port = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().min(1).max(65535));

const environment = z.object({
  DATABASE_URL: z
    .string()
    .trim()
    .refine((value) => {
      const url = URL.parse(value);
      return (
        url !== null &&
        ['postgres:', 'postgresql:'].includes(url.protocol) &&
        !!url.hostname &&
        url.pathname.length > 1 &&
        !url.hash
      );
    }, 'Expected a PostgreSQL URL with a host and database'),

  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  LOCAL_AUTH: z.enum(['true', 'false']).optional(),
  LOCAL_AI_MODEL: z.string().trim().optional(),
  LOCAL_AI_PORT: port.optional(),
  PORT: port.default(4000),
  HOST: z.string().trim().min(1).default('0.0.0.0'),
  LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'])
    .default('info'),
  CORS_ORIGINS: z
    .string()
    .trim()
    .transform((value) => (value === '' ? [] : value.split(',')))
    .pipe(z.array(origin))
    .optional(),
});

export const environmentSchema = environment.refine(
  ({ LOCAL_AUTH, NODE_ENV, HOST, DATABASE_URL }) => {
    if (LOCAL_AUTH !== 'true') {
      return true;
    }

    if (NODE_ENV === 'production' || HOST !== '127.0.0.1') {
      return false;
    }

    // 测试投递不能连接任意数据库，连接参数也不能改写目标。
    const db = URL.parse(DATABASE_URL);
    const name = NODE_ENV === 'test' ? 'dayweave_test' : 'dayweave_dev';
    const port = NODE_ENV === 'test' ? '55433' : '55432';
    return (
      db?.host === `127.0.0.1:${port}` &&
      db.username === name &&
      db.pathname === '/' + name &&
      !db.search
    );
  },
  { path: ['LOCAL_AUTH'], message: '仅允许回环地址和本机开发或测试库' },
);

export type Environment = z.infer<typeof environmentSchema>;
