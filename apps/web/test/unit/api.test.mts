import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../../../../packages/workspace/src/lib/api/client.ts";
import { login, restore, revokeSession, sendCode } from "../../../../packages/workspace/src/features/auth/api/session.ts";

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

  await assert.rejects(login(input.email, input.code), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.kind, "contract");
    assert.equal(error.status, 0);
    assert.doesNotMatch(error.message + JSON.stringify(error), /invalid|012345|alex@example/);
    return true;
  });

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

test("code and login normalize emails and preserve validation status codes", async (t) => {
  const email = "  Alex@EXAMPLE.TEST ";
  const code = "000013";
  const bodies: unknown[] = [];

  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.ok(typeof options.body === "string");
    bodies.push(JSON.parse(options.body));
    return url.endsWith("/code")
      ? new Response(null, { status: 204 })
      : Response.json({ token: "a".repeat(43), expiresAt: "2030-01-01T00:00:00Z" });
  });

  await assert.rejects(sendCode("invalid"), { status: 400 });
  await assert.rejects(login(email, "01234"), { status: 401 });
  assert.deepEqual(bodies, []);
  await sendCode(email);
  await login(email, code);
  assert.deepEqual(bodies, [{ email: "alex@example.test" }, { email: "alex@example.test", code }]);
});

test("recovery rejects a session with server-only fields", async (t) => {
  const current = {
    userId: "a24a6ea0-798d-4692-8386-b4a3c1350bbe",
    expiresAt: "2030-01-01T00:00:00Z",
    tokenHash: "unexpected",
  };

  t.mock.method(globalThis, "fetch", async () => Response.json(current));

  await assert.rejects(restore("x".repeat(43)), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.kind, "contract");
    assert.equal(error.status, 0);
    assert.doesNotMatch(error.message + JSON.stringify(error), /unexpected|tokenHash|x{43}/);
    return true;
  });
});

test("恢复会话沿用当前令牌，使用服务端到期时间且不携带用户资料", async (t) => {
  const token = "x".repeat(43);
  const expiresAt = "2030-01-01T00:00:00Z";
  t.mock.method(globalThis, "fetch", async () => Response.json({ userId: crypto.randomUUID(), expiresAt }));
  assert.deepEqual(await restore(token), { token, expiresAt });
});
