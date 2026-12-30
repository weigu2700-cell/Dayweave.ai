import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, loginSchema, request, restore } from "../src/app/api.ts";

test("login sends credentials only in JSON and rejects malformed sessions", async (t) => {
  const input = { email: "alex@example.test", code: "012345" };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "http://127.0.0.1:4000/api/auth/email/login");
    assert.equal(options.headers.has("Authorization"), false);
    assert.equal(options.redirect, "error");
    assert.deepEqual(JSON.parse(options.body), input);
    return Response.json({ token: "invalid" });
  });
  const result = await request("auth/email/login", "POST", input);
  assert.throws(() => loginSchema.parse(result));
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
  await request("auth/session", "DELETE", undefined, token);
});
