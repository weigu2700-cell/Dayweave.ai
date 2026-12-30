import { z } from "zod";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super("请求失败");
    this.status = status;
  }
}

export async function request(
  path: string,
  method: "GET" | "POST" | "DELETE" | "PATCH" = "GET",
  body?: unknown,
  token?: string,
): Promise<unknown> {
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (body !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch(`http://127.0.0.1:4000/api/${path}`, {
    method,
    headers,
    body: JSON.stringify(body),
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new ApiError(response.status);
  if (response.status !== 204) return response.json();
}

const expiresAt = z.iso.datetime();
export const loginSchema = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  expiresAt,
});
export type Session = z.infer<typeof loginSchema>;

export async function restore(token: string): Promise<Session> {
  if (!loginSchema.shape.token.safeParse(token).success) throw new ApiError(401);
  const data = await request("auth/session", "GET", undefined, token);
  const current = z.strictObject({ userId: z.uuid(), expiresAt }).parse(data);
  return { token, expiresAt: current.expiresAt };
}
