import assert from "node:assert/strict";
import test from "node:test";
import { permissions } from "../src/features/members/permissions.ts";
import { memberApi } from "../src/features/members/api/members.ts";

const owner = { familyId: "home", memberId: "owner", role: "owner" };
const regular = { familyId: "home", memberId: "me", role: "member" };
const linked = { ...regular, hasAccount: true };
const unlinked = { ...regular, memberId: "child", hasAccount: false };

test("only self and owner-managed unlinked names are editable", () => {
  assert.deepEqual(permissions(owner, linked), { self: false, rename: false, remove: true });
  assert.equal(permissions(owner, unlinked).rename, true);
  assert.equal(permissions(owner, owner).remove, false);
  assert.equal(permissions(regular, unlinked).rename, false);
  assert.deepEqual(permissions(regular, linked), { self: true, rename: true, remove: false });
});

test("remove and leave target different memberships without a body", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push([options.method, new URL(url).pathname]);
    assert.equal(options.body, undefined);
    assert.equal(options.headers.has("Content-Type"), false);
    return new Response(null, { status: 204 });
  });
  await memberApi("token", owner).remove("child");
  await memberApi("token", regular).leave();
  assert.deepEqual(calls, [
    ["DELETE", "/api/families/home/members/child"],
    ["POST", "/api/families/home/members/me/leave"],
  ]);
});
