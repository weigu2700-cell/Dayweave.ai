import type { ZodType } from "zod";
import { localApi } from "../../config/local-http.ts";

type ErrorKind = "http" | "network" | "timeout" | "aborted" | "contract";
type Method = "GET" | "POST" | "DELETE" | "PATCH";

type Options = {
  token?: string;
  method?: Method;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export class ApiError extends Error {
  readonly status: number;
  readonly kind: ErrorKind;
  readonly requestId?: string;

  constructor(status: number, kind: ErrorKind = "http", requestId?: string) {
    super("请求失败");
    this.status = status;
    this.kind = kind;
    this.requestId = requestId;
  }
}

export function request<T>(path: string, options: Options & { schema: ZodType<T> }): Promise<T>;
export function request(path: string, options: Options): Promise<unknown>;
export function request(path: string, method?: Method, body?: unknown, token?: string): Promise<unknown>;

export async function request(
  path: string,
  options: Method | (Options & { schema?: ZodType }) = "GET",
  legacyBody?: unknown,
  legacyToken?: string,
): Promise<unknown> {
  const { token, body, method = "GET", signal, timeoutMs = 15000, schema } =
    typeof options === "string" ? { method: options, body: legacyBody, token: legacyToken } : options;
  const headers = new Headers();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const payload = JSON.stringify(body);
  let requestId: string | undefined;
  let data: unknown;

  try {
    const response = await fetch(localApi + path, {
      method,
      headers,
      body: payload,
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      signal: combined,
    });
    requestId = response.headers.get("X-Request-ID") ?? undefined;

    if (!response.ok) {
      throw new ApiError(response.status, "http", requestId);
    }

    if (response.status !== 204) {
      data = await response.json();
    }
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (combined.aborted) {
      const expired = timeout.aborted && combined.reason === timeout.reason;
      throw new ApiError(0, expired ? "timeout" : "aborted", requestId);
    }

    throw new ApiError(0, error instanceof SyntaxError ? "contract" : "network", requestId);
  }

  if (!schema) {
    return data;
  }

  const result = schema.safeParse(data);

  if (!result.success) {
    throw new ApiError(0, "contract", requestId);
  }

  return result.data;
}
