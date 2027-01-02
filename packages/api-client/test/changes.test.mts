import assert from "node:assert/strict";
import test from "node:test";
import { createRequest } from "@dayweave/api-client";
import { createFamilyApi } from "@dayweave/api-client/families";
import { familyIdSchema } from "@dayweave/contracts/identifiers";

test("首次变更请求不带游标，后续只携带已校验的版本", async () => {
  const id = familyIdSchema.parse(crypto.randomUUID());
  const revision = crypto.randomUUID();
  const paths: string[] = [];

  const api = createFamilyApi(createRequest(async (path) => {
    paths.push(path);
    return Response.json({ revision });
  }));

  const { signal } = new AbortController();
  const first = await api.readChanges("owner", id, undefined, signal);
  await api.readChanges("owner", id, first.revision, signal);
  assert.deepEqual(paths, [`families/${id}/changes`, `families/${id}/changes?after=${revision}`]);
});
