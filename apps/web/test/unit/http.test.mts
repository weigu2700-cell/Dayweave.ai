import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { ApiError, request } from "../../../../packages/workspace/src/lib/api/client.ts";

test("对象参数保留本机请求限制，并返回校验转换后的数据", async (t) => {
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "http://127.0.0.1:4000/api/items");
    assert.equal(options.redirect, "error");
    assert.equal(options.credentials, "omit");
    assert.equal(options.cache, "no-store");
    assert.equal(options.method, "PATCH");
    assert.ok(options.headers instanceof Headers);
    assert.equal(options.headers.get("Authorization"), "Bearer session");
    assert.equal(options.headers.get("Content-Type"), "application/json");
    assert.equal(options.body, '{"done":true}');
    return Response.json(" ready ");
  });

  const result: string = await request("items", {
    method: "PATCH", token: "session", body: { done: true }, schema: z.string().trim(),
  });
  assert.equal(result, "ready");
});

test("响应错误保留请求编号，区分状态码和无效响应，丢弃敏感内容", async (t) => {
  const requestId = crypto.randomUUID();
  const headers = { "X-Request-ID": requestId };
  const responses = [
    new Response("private", { status: 401, headers }),
    new Response("private", { headers }),
    Response.json("private", { headers }),
    new Response(null, { status: 204, headers }),
  ];
  t.mock.method(globalThis, "fetch", async () => responses.shift());

  for (const status of [401, 0, 0, 0]) {
    await assert.rejects(request("items", { schema: z.boolean() }), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.kind, status ? "http" : "contract");
      assert.equal(error.status, status);
      assert.equal(error.requestId, requestId);
      assert.doesNotMatch(error.message + JSON.stringify(error), /private/);
      return true;
    });
  }
});

test("网络异常时不自动重试提交", async (t) => {
  const send = t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("offline");
  });

  await assert.rejects(request("items", { method: "POST" }), { kind: "network" });
  assert.equal(send.mock.callCount(), 1);
});

test("调用方取消与超时都能中断底层请求，错误可区分", async (t) => {
  const timeout = new AbortController();
  const caller = new AbortController();

  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    assert.equal(ms, 3000);
    return timeout.signal;
  });

  t.mock.method(globalThis, "fetch", (_url: string, { signal }: RequestInit) => {
    assert.ok(signal);

    return new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  });

  const first = request("items", { signal: caller.signal, timeoutMs: 3000 });
  caller.abort();
  await assert.rejects(first, { kind: "aborted" });

  const second = request("items", { signal: new AbortController().signal, timeoutMs: 3000 });
  timeout.abort();
  await assert.rejects(second, { kind: "timeout" });
});
