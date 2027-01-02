import assert from "node:assert/strict";
import test from "node:test";
import { createRequest } from "@dayweave/api-client";
import { createPlanApi } from "@dayweave/api-client/plans";
import { memberIdSchema } from "@dayweave/contracts/identifiers";

test("撤回分享保留版本、双方成员标识和空授权，冲突不重放", async () => {
  const input = {
    planId: crypto.randomUUID(), version: 7, scope: null,
    senderId: memberIdSchema.parse(crypto.randomUUID()),
    recipientId: memberIdSchema.parse(crypto.randomUUID()),
  };

  const requests: unknown[] = [];

  const plans = createPlanApi(createRequest(async (path, init) => {
    requests.push([path, init.method, init.body]);
    return new Response(null, { status: 409 });
  }));

  await assert.rejects(plans.sharePlan("owner", input), { status: 409 });
  assert.deepEqual(requests, [["plan-shares", "PATCH", JSON.stringify(input)]]);
});
