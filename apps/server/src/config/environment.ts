import { z } from 'zod';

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
});

export type Environment = z.infer<typeof environmentSchema>;
