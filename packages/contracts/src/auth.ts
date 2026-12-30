import { userIdSchema } from '@dayweave/contracts/identifiers';
import { z } from 'zod';

export const emailCodeRequestSchema = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
});

export const emailLoginRequestSchema = emailCodeRequestSchema.extend({
  code: z.string().regex(/^[0-9]{6}$/),
});

export const sessionTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const expiresAt = z.iso.datetime();

export const emailLoginResponseSchema = z.strictObject({
  token: sessionTokenSchema,
  expiresAt,
});

export const sessionResponseSchema = z.strictObject({
  userId: userIdSchema,
  expiresAt,
});

export type EmailLoginResponse = z.infer<typeof emailLoginResponseSchema>;
export type SessionResponse = z.infer<typeof sessionResponseSchema>;
