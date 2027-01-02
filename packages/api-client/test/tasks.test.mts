import assert from "node:assert/strict";
import test from "node:test";
import { createRequest } from "@dayweave/api-client";
import { createTaskApi } from "@dayweave/api-client/tasks";
import { familyIdSchema } from "@dayweave/contracts/identifiers";

test("模型不可用可回到手填，但家庭权限丢失不能被草稿降级逻辑吞掉", async () => {
  const family = familyIdSchema.parse(crypto.randomUUID());
  const statuses = [503, 401, 403, 404];
  const request = createRequest(async () => new Response(null, { status: statuses.shift() }));
  const tasks = createTaskApi(request, "owner", family);
  const draft = () => tasks.generate("去图书馆还书", "2026-11-04");
  assert.equal(await draft(), undefined);

  for (const status of [401, 403, 404]) {
    await assert.rejects(draft(), { kind: "http", status });
  }
});
