import {
  emailCodeRequestSchema,
  emailLoginRequestSchema,
  emailLoginResponseSchema,
  sessionResponseSchema,
  sessionTokenSchema,
  type EmailLoginResponse,
} from "@dayweave/contracts/auth";
import { ApiError, type ApiRequest } from "./client.ts";

export type Session = EmailLoginResponse;

export function createSessionApi(request: ApiRequest) {
  async function restore(token: string): Promise<Session> {
    if (!sessionTokenSchema.safeParse(token).success) {
      throw new ApiError(401);
    }

    const current = await request("auth/session", { token, schema: sessionResponseSchema });
    return { token, expiresAt: current.expiresAt };
  }

  async function sendCode(email: string) {
    const input = emailCodeRequestSchema.safeParse({ email });

    if (!input.success) {
      throw new ApiError(400);
    }

    return request("auth/email/code", { method: "POST", body: input.data });
  }

  async function login(email: string, code: string): Promise<Session> {
    const input = emailLoginRequestSchema.safeParse({ email, code });

    if (!input.success) {
      throw new ApiError(401);
    }

    return request("auth/email/login", { method: "POST", body: input.data, schema: emailLoginResponseSchema });
  }

  function revokeSession(token: string) {
    return request("auth/session", { method: "DELETE", token });
  }

  return { restore, sendCode, login, revokeSession };
}
