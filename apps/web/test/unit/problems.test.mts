import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, request } from "../../../../packages/workspace/src/lib/api/client.ts";

test("只识别公开的冲突码，旧版空响应和无效正文仍保留 HTTP 状态", async (t) => {
  const code = "NOTE_VERSION_CONFLICT";
  const headers = { "Content-Type": "Application/Problem+JSON ; charset=utf-8" };
  const bodies = [
    JSON.stringify({ status: 409, code, detail: "private" }),
    JSON.stringify({ status: 409, code: "private" }),
    JSON.stringify({ status: 404, code }),
    "private",
    null,
  ];
  t.mock.method(globalThis, "fetch", async () => new Response(bodies.shift(), { status: 409, headers }));

  for (const expected of [code, undefined, undefined, undefined, undefined]) {
    await assert.rejects(request("note"), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, expected);
      assert.doesNotMatch(JSON.stringify(error), /private/);
      return true;
    });
  }
});
