import { expect, test } from "@playwright/test";
import { button, createHome, invite, joinHome, login } from "./family-helpers";

test("取消删除不改动记事，家人移入回收站后另一位持续在户成员可恢复", async ({ page: owner, browser }) => {
  await login(owner, "trash-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  const member = await browser.newPage({ locale: "zh-CN" });

  try {
    await login(member, "trash-member@example.test");
    await joinHome(member, code);
    await expect(button(member, "添加记事")).toBeEnabled();
    await button(member, "添加采购记事").click();
    await expect(member.getByLabel("安排日期")).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    await member.getByLabel("记事标题").fill("买鲜奶");
    await button(member, "添加记事").click();
    const item = button(member, "编辑记事：买鲜奶");
    await expect(item).toBeVisible();
    // 验证通知中断时仍可处理已删除记事的旧点击。
    await owner.route("**/changes*", (route) => route.abort());
    await owner.getByRole("link", { name: "家庭概览" }).click();
    const stale = owner.getByRole("checkbox", { name: "买鲜奶" });
    await expect(stale).toBeVisible();
    await item.click();
    await button(member, "删除记事").click();
    const prompt = member.getByRole("alertdialog");
    await expect(prompt).toContainText("全家");
    await prompt.getByRole("button", { name: "取消" }).click();
    await expect(member.getByRole("dialog")).toBeVisible();
    await button(member, "删除记事").click();
    await button(member, "移入回收站").click();
    await expect(member.getByRole("dialog")).toHaveCount(0);
    await expect(item).toHaveCount(0);
    await member.reload();
    await button(member, "全部安排").click();
    await expect(item).toHaveCount(0);

    await stale.click();
    await expect(stale).toHaveCount(0);
    await button(owner, "回收站").click();
    await expect(owner.getByRole("dialog")).toContainText("买鲜奶");
    await button(owner, "恢复记事").click();
    await expect(owner.getByRole("alertdialog")).toContainText("新加入的家人");
    await owner.keyboard.press("Escape");
    await expect(button(owner, "恢复记事")).toBeFocused();
    await button(owner, "恢复记事").click();
    await button(owner, "确认恢复").click();
    await expect(owner.getByText("回收站为空")).toBeVisible();
    await button(owner, "关闭").click();
    await expect(button(owner, "编辑记事：买鲜奶")).toBeVisible();
    await member.reload();
    await expect(item).toBeVisible();
  } finally {
    await member.close();
  }
});
