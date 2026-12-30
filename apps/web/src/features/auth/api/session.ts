import { z } from "zod";
import { ApiError, request } from "../../../lib/http/client.ts";

const expiresAt = z.iso.datetime();
const loginSchema = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  expiresAt,
});
export type Session = z.infer<typeof loginSchema>;

export async function restore(token: string): Promise<Session> {
  if (!loginSchema.shape.token.safeParse(token).success) {
    throw new ApiError(401);
  }

  const data = await request("auth/session", "GET", undefined, token);
  const current = z.strictObject({ userId: z.uuid(), expiresAt }).parse(data);
  return { token, expiresAt: current.expiresAt };
}

export function sendCode(email: string) {
  return request("auth/email/code", "POST", { email });
}

export async function login(email: string, code: string): Promise<Session> {
  const data = await request("auth/email/login", "POST", { email, code });
  return loginSchema.parse(data);
}

export function revokeSession(token: string) {
  return request("auth/session", "DELETE", undefined, token);
}
