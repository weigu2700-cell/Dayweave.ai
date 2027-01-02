import assert from "node:assert/strict";
import test from "node:test";
import { createRequest } from "@dayweave/api-client";
import { createNoteApi } from "@dayweave/api-client/note";
import { familyIdSchema } from "@dayweave/contracts/identifiers";

test("便签版本冲突只重读一次，重读失去权限时通知宿主", async () => {
  const family = familyIdSchema.parse(crypto.randomUUID());
  const calls: string[] = [];

  const request = createRequest(async (_, init) => {
    calls.push(init.method ?? "");
    return new Response(null, { status: calls.length === 1 ? 409 : 403 });
  });

  const transfer = createNoteApi(request, "owner", family, async (error) => {
    calls.push("denied " + error.status);
  });

  await assert.rejects(transfer({ text: "买牛奶", version: 1 }), { status: 403 });
  assert.deepEqual(calls, ["PATCH", "GET", "denied 403"]);
});
