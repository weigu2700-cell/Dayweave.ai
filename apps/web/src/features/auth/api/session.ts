import {
  emailCodeRequestSchema,
  emailLoginRequestSchema,
  emailLoginResponseSchema,
  sessionResponseSchema,
  sessionTokenSchema,
  type EmailLoginResponse,
} from "@dayweave/contracts/auth";
import { ApiError, request } from "../../../lib/http/client.ts";

export type Session = EmailLoginResponse;

export async function restore(token: string): Promise<Session> {
  if (!sessionTokenSchema.safeParse(token).success) {
    throw new ApiError(401);
  }

  const data = await request("auth/session", "GET", undefined, token);
  const current = sessionResponseSchema.parse(data);
  return { token, expiresAt: current.expiresAt };
}

export async function sendCode(email: string) {
  const input = emailCodeRequestSchema.safeParse({ email });

  if (!input.success) {
    throw new ApiError(400);
  }

  return request("auth/email/code", "POST", input.data);
}

export async function login(email: string, code: string): Promise<Session> {
  const input = emailLoginRequestSchema.safeParse({ email, code });

  if (!input.success) {
    throw new ApiError(401);
  }

  const data = await request("auth/email/login", "POST", input.data);
  return emailLoginResponseSchema.parse(data);
}

export function revokeSession(token: string) {
  return request("auth/session", "DELETE", undefined, token);
}
