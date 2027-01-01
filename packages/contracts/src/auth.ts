import { userIdSchema } from '@dayweave/contracts/identifiers';
import { validText } from '@dayweave/contracts/text';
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

const profileColor = z.enum(['indigo', 'teal', 'rose', 'amber']);

export const profileSchema = z.strictObject({
  email: z.string(),
  nickname: validText.regex(/^[\s\S]{0,50}$/u),
  avatarColor: profileColor,
  theme: z.enum(['system', 'light', 'dark']),
  accent: profileColor,
  language: z.enum(['auto', 'zh', 'en']).nullable(),
  calendarView: z.enum(['week', 'members']),
  reduceMotion: z.boolean(),
  version: z.int32().positive(),
});

export const profileUpdateSchema = profileSchema.omit({ email: true });
export type Profile = z.infer<typeof profileSchema>;
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;
