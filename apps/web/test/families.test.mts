import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createFamily, overview } from "../src/features/families/api/families.ts";

const family = {
  familyId: randomUUID(),
  memberId: randomUUID(),
  name: "小家",
  displayName: "阿林",
  role: "owner",
};

test("only loads accessible family summaries and verifies the selected ID", async (t) => {
  const results = [[], [family], family, [family], { ...family, familyId: randomUUID() }];

  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.ok(options.headers instanceof Headers);
    assert.equal(options.headers.get("Authorization"), "Bearer token");
    return Response.json(results.shift());
  });

  assert.deepEqual(await overview("token"), { list: [], current: null, members: [] });
  assert.deepEqual((await overview("token")).current, family);
  await assert.rejects(overview("token", family.familyId), /家庭信息不一致/);
});

test("validates before creating once and sends no user identity", async (t) => {
  const post = t.mock.method(globalThis, "fetch", async (_: string, options: RequestInit) => {
    assert.ok(typeof options.body === "string");
    assert.deepEqual(JSON.parse(options.body), { name: "小家", displayName: "阿林" });
    return Response.json({ familyId: family.familyId, memberId: family.memberId });
  });

  const input = new FormData();
  input.set("name", " 小家 ");
  await assert.rejects(createFamily("token", input));
  input.set("displayName", "阿林");
  assert.equal(await createFamily("token", input), family.familyId);
  assert.equal(post.mock.callCount(), 1);
});

test("switching fetches the selected family even when both names match", async (t) => {
  const next = { ...family, familyId: randomUUID(), memberId: randomUUID() };

  const requests = t.mock.method(globalThis, "fetch", async (url: string) => {
    const path = new URL(url).pathname;

    if (path === "/api/families") {
      return Response.json([family, next]);
    }

    if (path === `/api/families/${next.familyId}/members`) {
      return Response.json([]);
    }

    assert.equal(path, `/api/families/${next.familyId}`);
    return Response.json(next);
  });

  assert.deepEqual((await overview("token", next.familyId, true)).current, next);
  assert.equal(requests.mock.callCount(), 3);
});

test("invalid and inaccessible routes never fetch another family", async (t) => {
  const requests = t.mock.method(globalThis, "fetch", async (url: string) => {
    assert.equal(new URL(url).pathname, "/api/families");
    return Response.json([family]);
  });

  await assert.rejects(overview("token", "../auth/session"), { status: 404 });
  assert.equal(requests.mock.callCount(), 0);
  await assert.rejects(overview("token", randomUUID()), { status: 404 });
  assert.equal(requests.mock.callCount(), 1);
});
