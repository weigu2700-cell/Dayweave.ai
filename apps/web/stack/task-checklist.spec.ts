import { expect, test } from "@playwright/test";
import { button, createHome, invite, joinHome, login } from "./family-helpers";

test("旧页面仍勾对牛奶，删除冲突保留草稿，撤销恢复原勾选", async ({ page: owner, browser }) => {
  await login(owner, "list-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  await owner.getByRole("link", { name: "家庭概览" }).click();
  await expect(button(owner, "添加记事")).toBeEnabled();
  await button(owner, "添加采购记事").click();
  await expect(owner.getByLabel("安排日期")).not.toHaveValue("");
  await owner.getByLabel("记事标题").fill("早餐补货");
  await button(owner, "添加子项").click();
  await owner.getByLabel("子项 1", { exact: true }).fill("面包");
  await button(owner, "添加子项").click();
  await owner.getByLabel("子项 2", { exact: true }).fill("牛奶");
  await button(owner, "添加记事").click();
  const edit = button(owner, "编辑记事：早餐补货");
  await expect(edit).toBeVisible();
  const member = await browser.newPage({ locale: "zh-CN" });

  try {
    await login(member, "list-member@example.test");
    await joinHome(member, code);
    const milk = member.getByRole("checkbox", { name: "牛奶" });
    await expect(milk).toBeVisible();
    await edit.click();
    const dialog = owner.getByRole("dialog");
    const first = dialog.getByLabel("子项 1", { exact: true });
    const second = dialog.getByLabel("子项 2", { exact: true });
    await second.press("Alt+ArrowUp");
    await expect(first).toBeFocused();
    await expect(first).toHaveValue("牛奶");
    const preview = dialog.getByRole("region", { name: "变更预览" });
    await second.fill("吐司");
    const reordered = preview.locator("div").filter({ hasText: "排序" });
    await expect(reordered.filter({ hasText: "面包" }).locator("strong")).toHaveText("2. 吐司");
    await button(owner, "确认修改").click();
    await expect(dialog).toBeHidden();

    await edit.click();
    await button(owner, "移除子项 1").click();
    await expect(first).toBeFocused();
    await first.fill("旧稿");
    await milk.click();
    await expect(milk).toBeChecked();
    await expect(member.getByRole("checkbox", { name: "吐司" })).not.toBeChecked();
    await button(owner, "确认修改").click();
    await expect(dialog.getByRole("alert")).toContainText("已更新");
    await expect(first).toHaveValue("旧稿");
    await button(owner, "取消").click();

    await edit.click();
    await button(owner, "移除子项 1").click();
    await button(owner, "添加子项").click();
    await expect(second).toBeFocused();
    await second.fill("红茶");
    await button(owner, "上移子项 2").click();
    await expect(first).toHaveValue("红茶");
    await expect(preview).toContainText("牛奶");
    await expect(preview).toContainText("红茶");
    await button(owner, "确认修改").click();
    const tea = owner.getByRole("checkbox", { name: "红茶" });
    await expect(tea).toBeVisible();
    await expect(tea).not.toBeChecked();
    const bread = owner.getByRole("checkbox", { name: "吐司" });
    await bread.click();
    await expect(bread).toBeChecked();
    await button(owner, "撤销修改").click();
    await expect(owner.getByRole("checkbox", { name: "牛奶" })).toBeChecked();
    await owner.reload();
    await expect(bread).toBeChecked();
    await expect(tea).toHaveCount(0);
  } finally {
    await member.close();
  }
});
