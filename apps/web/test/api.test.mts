import assert from "node:assert/strict";
import test from "node:test";
import { ZodError } from "zod";
import { ApiError } from "../src/lib/http/client.ts";
import { login, restore, revokeSession } from "../src/features/auth/api/session.ts";

test("login sends credentials only in JSON and rejects malformed sessions", async (t) => {
  const input = { email: "alex@example.test", code: "012345" };
  const session = { token: "a".repeat(43), expiresAt: "2030-01-01T00:00:00Z" };

  const post = t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.ok(options.headers instanceof Headers);
    assert.equal(options.method, "POST");
    assert.equal(url, "http://127.0.0.1:4000/api/auth/email/login");
    assert.equal(options.headers.has("Authorization"), false);
    assert.equal(options.redirect, "error");
    assert.ok(typeof options.body === "string");
    assert.deepEqual(JSON.parse(options.body), input);
    return Response.json(post.mock.callCount() === 0 ? { token: "invalid" } : session);
  });

  await assert.rejects(login(input.email, input.code), ZodError);
  assert.deepEqual(await login(input.email, input.code), session);
  assert.equal(post.mock.callCount(), 2);
});

test("session recovery preserves 401 and logout needs no JSON", async (t) => {
  const token = "x".repeat(43);
  const methods: string[] = [];

  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.ok(options.headers instanceof Headers);
    assert.equal(url, "http://127.0.0.1:4000/api/auth/session");
    assert.ok(options.method);
    methods.push(options.method);
    assert.equal(options.headers.get("Authorization"), `Bearer ${token}`);
    assert.equal(options.headers.has("Content-Type"), false);
    return new Response(null, { status: options.method === "DELETE" ? 204 : 401 });
  });

  await assert.rejects(restore(token), (e) => e instanceof ApiError && e.status === 401);
  await assert.rejects(restore("bad\nvalue"), { status: 401 });
  assert.deepEqual(methods, ["GET"]);
  await revokeSession(token);
  assert.deepEqual(methods, ["GET", "DELETE"]);
});
