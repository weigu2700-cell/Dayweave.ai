import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, createRequest } from "@dayweave/api-client";

test("独立传输实例不会串用凭据，服务拒绝访问时保留状态码", async () => {
  const denied = createRequest(async (path, init) => {
    assert.equal(path, "families");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer test");
    return new Response(null, { status: 403 });
  });

  const guest = createRequest(async (_, init) => {
    assert.equal(new Headers(init.headers).has("authorization"), false);
    return new Response(null, { status: 204 });
  });

  await assert.rejects(denied("families", { token: "test" }), (error) => error instanceof ApiError && error.status === 403);
  await guest("auth/email/code", { method: "POST" });
});
