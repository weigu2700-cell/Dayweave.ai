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

  const current = await request("auth/session", { token, schema: sessionResponseSchema });
  return { token, expiresAt: current.expiresAt };
}

export async function sendCode(email: string) {
  const input = emailCodeRequestSchema.safeParse({ email });

  if (!input.success) {
    throw new ApiError(400);
  }

  return request("auth/email/code", { method: "POST", body: input.data });
}

export async function login(email: string, code: string): Promise<Session> {
  const input = emailLoginRequestSchema.safeParse({ email, code });

  if (!input.success) {
    throw new ApiError(401);
  }

  return request("auth/email/login", { method: "POST", body: input.data, schema: emailLoginResponseSchema });
}

export function revokeSession(token: string) {
  return request("auth/session", { method: "DELETE", token });
}
