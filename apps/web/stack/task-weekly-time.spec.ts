import { expect, test } from "@playwright/test";
import { button, createHome, invite, joinHome, login } from "./family-helpers";

test("按原序号批量改时间，家人刚完成时不覆盖，核对后可撤销各次钟点", async ({ page: owner, browser }) => {
  await login(owner, "time-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  const member = await browser.newPage({ locale: "zh-CN" });

  try {
    await login(member, "time-member@example.test");
    await joinHome(member, code);
    await expect(button(member, "添加记事")).toBeEnabled();
    await owner.getByRole("link", { name: "家庭概览" }).click();
    await expect(button(owner, "添加记事")).toBeEnabled();
    await button(owner, "添加孩子记事").click();
    await owner.getByLabel("记事标题").fill("钢琴课");
    await owner.getByLabel("安排时间").fill("16:30");
    await owner.getByLabel("重复安排").selectOption("5");
    await owner.getByLabel("负责人", { exact: true }).selectOption("rotation");
    const order = owner.getByRole("group", { name: "轮值顺序" });
    await order.getByRole("button", { name: "小雨", exact: true }).click();
    await order.getByRole("button", { name: "小满", exact: true }).click();
    await button(owner, "添加 5 次轮值").click();
    const rows = button(owner, "编辑记事：钢琴课");
    await expect(rows).toHaveCount(1);
    await button(owner, "全部安排").click();
    await rows.nth(2).click();
    const dialog = owner.getByRole("dialog");
    await dialog.getByLabel("安排时间").fill("17:00");
    await button(owner, "确认修改").click();
    await expect(rows.nth(2)).toContainText("17:00");
    await rows.nth(1).click();
    await dialog.getByLabel("修改范围").selectOption("following");
    const target = dialog.locator('input[type="time"]:visible');
    await target.fill("18:15");
    const checks = dialog.getByRole("checkbox");
    await expect(checks).toHaveCount(4);
    await expect(checks.nth(1)).not.toBeChecked();
    await expect(button(owner, "确认修改 3 次")).toBeEnabled();

    await checks.first().click();
    await member.reload();
    await button(member, "全部安排").click();
    const last = member.getByRole("checkbox", { name: /钢琴课.*5\/5/ });
    await last.click();
    await expect(last).toBeChecked();

    // 确认冲突后如果读取最新列表失败，不能让用户误把本地快照当成新安排。
    await owner.route("**/tasks", (route) => route.abort(), { times: 1 });
    await button(owner, "确认修改 2 次").click();
    await expect(dialog.getByRole("alert")).toContainText("未能确认");
    await expect(button(owner, "核对最新安排")).toHaveCount(0);
    await expect(target).toHaveValue("18:15");
    await button(owner, "确认修改 2 次").click();
    await expect(dialog.getByRole("alert")).toContainText("均未修改");
    await expect(target).toHaveValue("18:15");
    await button(owner, "核对最新安排").click();
    await expect(checks).toHaveCount(3);
    await expect(checks.first()).not.toBeChecked();
    await checks.first().click();
    await checks.nth(1).click();
    await checks.last().click();
    await button(owner, "确认修改 2 次").click();
    await expect(rows).toContainText(["16:30", "18:15", "18:15", "16:30"]);
    await button(owner, "撤销修改").click();
    await expect(rows).toContainText(["16:30", "16:30", "17:00", "16:30"]);
    await rows.nth(3).click();
    await dialog.getByLabel("修改范围").selectOption("series");
    await button(owner, "清空时间").click();
    await expect(checks).toHaveCount(4);
    const saved = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();

    await owner.route("**/tasks/weekly-time", async (route) => {
      const response = await route.fetch({ url: process.env.STACK_API + new URL(route.request().url()).pathname });
      saved.resolve();
      await release.promise;
      await route.fulfill({ response });
    }, { times: 1 });

    await button(owner, "确认修改 2 次").click();
    await saved.promise;
    await button(owner, "关闭").click();
    await button(owner, "切换家庭").click();
    const settings = owner.getByRole("dialog", { name: "家庭管理" });
    await expect(settings).toBeVisible();
    release.resolve();
    await expect(owner.locator('[aria-label="编辑记事：钢琴课"]').first()).not.toContainText("16:30");
    await expect(settings).toBeVisible();
    await owner.keyboard.press("Escape");
    await expect(rows.first()).not.toContainText("16:30");
    await expect(rows.nth(1)).toContainText("16:30");
    await expect(rows.nth(3)).not.toContainText("16:30");
    await expect(rows.last()).toContainText("16:30");

    await owner.getByRole("combobox", { name: "语言" }).selectOption("en");
    await button(owner, "Edit task: 钢琴课").first().click();
    await dialog.getByLabel("Edit scope").selectOption("series");
    await expect(dialog.getByRole("checkbox")).toHaveCount(4);
  } finally {
    await member.close();
  }
});
