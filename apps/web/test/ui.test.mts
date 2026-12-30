import assert from "node:assert/strict";
import test from "node:test";
import { familyMemberSummarySchema, taskDraftSchema } from "@dayweave/contracts";
import { avatarInitial, categoryColors, categoryNames, createMemberLabel } from "@dayweave/ui";

test("共享头像保留完整码点，每个记事分类都有名称和颜色", () => {
  assert.equal(avatarInitial("  𠮷田"), "𠮷");

  for (const category of taskDraftSchema.shape.category.options) {
    assert.ok(categoryNames[category]);
    assert.match(categoryColors[category], /^#[\da-f]{6}$/i);
  }
});

test("只有同名成员显示编号", () => {
  const members = ["小满", "小满", "阿林"].map((displayName) => familyMemberSummarySchema.parse({
    memberId: crypto.randomUUID(), displayName, role: "member", hasAccount: true,
  }));
  const label = createMemberLabel(members);
  assert.equal(label(members[0]), "小满 · " + members[0].memberId.slice(0, 8));
  assert.equal(label(members[1]), "小满 · " + members[1].memberId.slice(0, 8));
  assert.equal(label(members[2]), "阿林");
});
