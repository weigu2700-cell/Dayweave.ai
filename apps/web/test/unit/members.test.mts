import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { familySummarySchema } from "@dayweave/contracts";
import { memberIdSchema } from "@dayweave/contracts/identifiers";
import test from "node:test";
import { permissions } from "../../../../packages/workspace/src/features/members/utils/permissions.ts";
import { memberApi } from "../../../../packages/workspace/src/features/members/api/members.ts";

const home = familySummarySchema.parse({
  familyId: randomUUID(), memberId: randomUUID(), role: "owner", name: "小家", displayName: "小林",
});
const owner = { ...home, hasAccount: true };
const regular = familySummarySchema.parse({ ...home, memberId: randomUUID(), role: "member", displayName: "小夏" });
const linked = { ...regular, hasAccount: true };
const unlinked = { ...regular, memberId: memberIdSchema.parse(randomUUID()), hasAccount: false };

test("only self and owner-managed unlinked names are editable", () => {
  assert.deepEqual(permissions(owner, linked), { self: false, rename: false, remove: true });
  assert.equal(permissions(owner, unlinked).rename, true);
  assert.equal(permissions(owner, owner).remove, false);
  assert.equal(permissions(regular, unlinked).rename, false);
  assert.deepEqual(permissions(regular, linked), { self: true, rename: true, remove: false });
});

test("remove and leave target different memberships without a body", async (t) => {
  const calls: [string, string][] = [];

  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.ok(options.headers instanceof Headers);
    assert.ok(options.method);
    calls.push([options.method, new URL(url).pathname]);
    assert.equal(options.body, undefined);
    assert.equal(options.headers.has("Content-Type"), false);
    return new Response(null, { status: 204 });
  });

  await memberApi("token", owner).remove(unlinked.memberId);
  await memberApi("token", regular).leave();
  assert.deepEqual(calls, [
    ["DELETE", `/api/families/${owner.familyId}/members/${unlinked.memberId}`],
    ["POST", `/api/families/${regular.familyId}/members/${regular.memberId}/leave`],
  ]);
});
