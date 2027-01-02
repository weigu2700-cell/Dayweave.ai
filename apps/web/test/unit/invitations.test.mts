import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../../../packages/workspace/src/lib/api/client.ts";
import { invitationApi, joinFamily } from "../../../../packages/workspace/src/features/invitations/api/invitations.ts";

const invitationId = randomUUID();
const secret = "a".repeat(43);

test("only creation accepts a token in the invitation response", async (t) => {
  const summary = {
    invitationId,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  };
  const record = { ...summary, token: secret };
  const path = "http://127.0.0.1:4000/api/families/home/invitations";
  const calls: [string, string][] = [];
  const lists = [[summary], [record]];
  const api = invitationApi("session", "home");

  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.ok(options.headers instanceof Headers);
    assert.equal(options.body, undefined);
    assert.equal(options.headers.get("Authorization"), "Bearer session");
    assert.ok(options.method);
    calls.push([options.method, url]);

    if (options.method === "GET") {
      return Response.json(lists.shift());
    }

    if (options.method === "POST") {
      return Response.json(record);
    }

    return new Response(null, { status: 204 });
  });

  assert.equal((await api.create()).token, secret);
  assert.deepEqual(await api.list(), [summary]);

  await assert.rejects(api.list(), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.kind, "contract");
    assert.equal(error.status, 0);
    assert.doesNotMatch(error.message + JSON.stringify(error), /a{43}/);
    return true;
  });

  await api.revoke(invitationId);
  assert.deepEqual(calls, [
    ["POST", path],
    ["GET", path],
    ["GET", path],
    ["DELETE", `${path}/${invitationId}`],
  ]);
});

test("join keeps the invitation in JSON, independent of the session", async (t) => {
  const form = new FormData();
  form.set("displayName", " 新成员 ");

  const submit = t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.ok(options.headers instanceof Headers);
    assert.equal(options.method, "POST");
    assert.equal(url, "http://127.0.0.1:4000/api/family-invitations/accept");
    assert.equal(options.headers.get("Authorization"), "Bearer session");
    assert.ok(typeof options.body === "string");
    assert.deepEqual(JSON.parse(options.body), { displayName: "新成员", token: secret });
    return new Response(null, { status: 409 });
  });

  await assert.rejects(joinFamily("session", form), { status: 400 });
  form.set("token", secret);
  await assert.rejects(joinFamily("session", form), { status: 409 });
  assert.equal(submit.mock.callCount(), 1);
});

test("接受邀请后返回家庭编号，不能把成员编号当成跳转目标", async (t) => {
  const familyId = randomUUID();
  const form = new FormData();
  form.set("displayName", "小林");
  form.set("token", secret);
  t.mock.method(globalThis, "fetch", async () => Response.json({ familyId, memberId: randomUUID() }));
  assert.equal(await joinFamily("session", form), familyId);
});
