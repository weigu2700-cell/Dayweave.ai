import assert from "node:assert/strict";
import test from "node:test";
import { familyMemberSummarySchema, familySummarySchema, taskDraftSchema } from "@dayweave/contracts";
import { avatarInitial, categoryColors, categoryNames, createMemberLabel, roleLabels } from "@dayweave/ui";
import { createFamilyLabel } from "../../../../packages/workspace/src/features/families/utils/familyLabels.ts";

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

test("家庭列表与桌面使用相同的角色名称和同名家庭编号", () => {
  const families = ["小家", "小家", "外婆家"].map((name) => familySummarySchema.parse({
    familyId: crypto.randomUUID(), memberId: crypto.randomUUID(), name, displayName: "小满", role: "owner",
  }));
  const label = createFamilyLabel(families);
  assert.equal(label(families[0]), "小家 · 编号 " + families[0].familyId.slice(0, 8));
  assert.equal(label(families[1]), "小家 · 编号 " + families[1].familyId.slice(0, 8));
  assert.equal(label(families[2]), "外婆家");
  assert.equal(label({ ...families[2], name: "新加入的家庭" }), "新加入的家庭");
  assert.equal(roleLabels.owner, "所有者");
  assert.equal(roleLabels.member, "普通成员");
});
