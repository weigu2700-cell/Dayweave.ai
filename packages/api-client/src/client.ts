import { conflictProblem, type ConflictCode } from "@dayweave/contracts/problems";
import type { ZodType } from "zod";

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
  readonly code?: ConflictCode;

  constructor(status: number, kind: ErrorKind = "http", requestId?: string, code?: ConflictCode) {
    super("请求失败");
    this.status = status;
    this.kind = kind;
    this.requestId = requestId;
    this.code = code;
  }
}

type Send = (path: string, init: RequestInit) => Promise<Response>;

export function createRequest(send: Send) {
  function request<T>(path: string, options: Options & { schema: ZodType<T> }): Promise<T>;
  function request(path: string, options?: Options): Promise<unknown>;

  function request(path: string, options: Options & { schema?: ZodType } = {}) {
    return transfer(send, path, options);
  }

  return request;
}

export type ApiRequest = ReturnType<typeof createRequest>;

async function transfer(send: Send, path: string, options: Options & { schema?: ZodType }): Promise<unknown> {
  const { token, body, method = "GET", signal, timeoutMs = 15000, schema } = options;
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
    const response = await send(path, {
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
      let code: ConflictCode | undefined;

      // 旧服务端或网关可能只返回状态码，不能因解析失败丢掉已经确认的冲突。
      const mediaType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();

      if (response.status === 409 && mediaType === "application/problem+json") {
        const problem: unknown = await response.json().catch(() => undefined);
        code = conflictProblem.safeParse(problem).data?.code;
      }

      throw new ApiError(response.status, "http", requestId, code);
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
