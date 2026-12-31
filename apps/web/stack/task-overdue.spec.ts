import { expect, test } from "@playwright/test";
import { button, createHome, invite, joinHome, login } from "./family-helpers";

test("逾期改到今天后移出，撤销恢复原日并保留家人刚勾选的子项", async ({ page: owner, browser }) => {
  const now = new Date();
  await owner.clock.setFixedTime(now);
  await login(owner, "overdue-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  await owner.getByRole("link", { name: "家庭概览" }).click();
  await expect(button(owner, "添加记事")).toBeEnabled();
  await button(owner, "添加采购记事").click();
  await expect(owner.getByLabel("安排日期")).not.toHaveValue("");
  const today = await owner.getByLabel("安排日期").inputValue();
  await owner.getByLabel("记事标题").fill("补货");
  await owner.getByLabel("安排日期").fill("2024-02-29");
  await owner.getByLabel("安排时间").fill("16:30");
  await owner.getByLabel("负责人", { exact: true }).selectOption({ label: "小雨（我）" });
  await button(owner, "添加子项").click();
  await owner.getByLabel("子项 1", { exact: true }).fill("牛奶");
  await button(owner, "添加记事").click();
  const overdue = button(owner, "逾期 1");
  await overdue.click();
  await button(owner, "编辑记事：补货").click();
  const dialog = owner.getByRole("dialog");
  await button(owner, "改到今天").click();
  const preview = dialog.getByRole("region", { name: "变更预览" });
  await expect(preview).toContainText("2024-02-29");
  await expect(preview).toContainText(today);
  const member = await browser.newPage({ locale: "zh-CN" });

  try {
    await member.clock.setFixedTime(now);
    await login(member, "overdue-member@example.test");
    await joinHome(member, code);
    await button(member, "逾期 1").click();
    const milk = member.getByRole("checkbox", { name: "牛奶" });
    await milk.click();
    await expect(milk).toBeChecked();
    await button(owner, "确认修改").click();
    await expect(owner.getByText("暂无逾期记事")).toBeVisible();
    await expect(owner.getByRole("heading", { name: "逾期", exact: true })).toBeFocused();
    await expect(button(owner, "逾期")).toHaveAttribute("aria-pressed", "true");
    await member.reload();
    await expect(milk).toBeChecked();
    await expect(member.getByTitle("补货的负责人：小雨")).toBeVisible();
    await expect(button(member, "编辑记事：补货")).toContainText("16:30");

    await button(owner, "撤销修改").click();
    await expect(overdue).toHaveAttribute("aria-pressed", "true");
    await owner.reload();
    await overdue.click();
    await expect(owner.getByRole("checkbox", { name: "牛奶" })).toBeChecked();
    await button(owner, "编辑记事：补货").click();
    await expect(dialog.getByLabel("安排日期")).toHaveValue("2024-02-29");
    await expect(dialog.getByLabel("安排时间")).toHaveValue("16:30");
    await expect(dialog.getByLabel("负责人", { exact: true }).locator("option:checked")).toHaveText("小雨（我）");
  } finally {
    await member.close();
  }
});
