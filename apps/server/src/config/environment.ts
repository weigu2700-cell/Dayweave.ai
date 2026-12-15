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

export const environmentSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().min(1).max(65535))
    .default(4000),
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

export type Environment = z.infer<typeof environmentSchema>;
