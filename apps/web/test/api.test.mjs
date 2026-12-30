import assert from "node:assert/strict";
import test from "node:test";
import { ZodError } from "zod";
import { ApiError } from "../src/lib/http/client.ts";
import { login, restore, revokeSession } from "../src/features/auth/api/session.ts";

test("login sends credentials only in JSON and rejects malformed sessions", async (t) => {
  const input = { email: "alex@example.test", code: "012345" };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "http://127.0.0.1:4000/api/auth/email/login");
    assert.equal(options.headers.has("Authorization"), false);
    assert.equal(options.redirect, "error");
    assert.deepEqual(JSON.parse(options.body), input);
    return Response.json({ token: "invalid" });
  });
  await assert.rejects(login(input.email, input.code), ZodError);
});

test("session recovery preserves 401 and logout needs no JSON", async (t) => {
  const token = "x".repeat(43);
  const fetchMock = t.mock.method(globalThis, "fetch", async (_, options) => {
    assert.equal(options.headers.get("Authorization"), `Bearer ${token}`);
    assert.equal(options.headers.has("Content-Type"), false);
    return new Response(null, { status: options.method === "DELETE" ? 204 : 401 });
  });
  await assert.rejects(restore(token), (e) => e instanceof ApiError && e.status === 401);
  await assert.rejects(restore("bad\nvalue"), { status: 401 });
  assert.equal(fetchMock.mock.callCount(), 1);
  await revokeSession(token);
});
