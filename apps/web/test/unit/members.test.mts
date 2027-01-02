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

test("新增和改名先校验称呼，只有合法名称去掉首尾空白后才发送", async (t) => {
  const api = memberApi("token", owner);
  const member = { memberId: unlinked.memberId, role: "member", hasAccount: false };
  const calls: unknown[] = [];
  const path = `/api/families/${owner.familyId}/members`;

  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.ok(typeof options.body === "string");
    calls.push([options.method, new URL(url).pathname, JSON.parse(options.body)]);
    const displayName = options.method === "POST" ? "小夏" : "夏夏";
    return Response.json({ ...member, displayName });
  });

  await assert.rejects(api.add("   "), { status: 400 });
  await assert.rejects(api.rename(member.memberId, "夏".repeat(51)), { status: 400 });
  assert.equal(calls.length, 0);
  assert.deepEqual(await api.add(" 小夏 "), { ...member, displayName: "小夏" });
  assert.deepEqual(await api.rename(member.memberId, " 夏夏 "), { ...member, displayName: "夏夏" });
  assert.deepEqual(calls, [
    ["POST", path, { displayName: "小夏" }],
    ["PATCH", path + "/" + member.memberId, { displayName: "夏夏" }],
  ]);
});
