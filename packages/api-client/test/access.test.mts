import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "@dayweave/api-client";
import { needsFamilyAccessCheck } from "@dayweave/api-client/access";

test("只有家庭访问相关的 API 错误需要重新核权", () => {
  for (const status of [401, 403, 404]) {
    assert.ok(needsFamilyAccessCheck(new ApiError(status)));
  }

  for (const error of [new ApiError(0), new ApiError(409), new ApiError(500), { status: 401 }, null]) {
    assert.equal(needsFamilyAccessCheck(error), false);
  }
});
