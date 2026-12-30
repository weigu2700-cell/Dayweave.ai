import assert from "node:assert/strict";
import test from "node:test";
import { taskDraftSchema } from "@dayweave/contracts";
import { avatarInitial, categoryColors, categoryNames } from "@dayweave/ui";

test("共享头像保留完整码点，每个记事分类都有名称和颜色", () => {
  assert.equal(avatarInitial("  𠮷田"), "𠮷");

  for (const category of taskDraftSchema.shape.category.options) {
    assert.ok(categoryNames[category]);
    assert.match(categoryColors[category], /^#[\da-f]{6}$/i);
  }
});
