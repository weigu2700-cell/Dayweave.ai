import assert from "node:assert/strict";
import test from "node:test";
import { createRequest } from "@dayweave/api-client";
import { createProfileApi } from "@dayweave/api-client/profile";

test("读取本人资料需要账号令牌并拒绝错误结构", async () => {
  const profile = createProfileApi(createRequest(async (path, init) => {
    assert.equal(path, "auth/profile");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer owner");
    return Response.json({ email: "private" });
  }));

  await assert.rejects(profile.fetchProfile("owner", new AbortController().signal), { kind: "contract" });
});
