import { expect, test, network } from "../fixtures/client";
import { switchLanguage } from "../fixtures/profile";
import { button, createHome, invite, joinHome, login, stackApi } from "./family-helpers";

test("按原序号批量改时间，家人刚完成时不覆盖，核对后可撤销各次钟点", async ({ page: owner, newPage }) => {
  await login(owner, "time-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  const member = await newPage();

  try {
    await login(member, "time-member@example.test");
    await joinHome(member, code);
    await expect(button(member, "添加记事")).toBeEnabled();
    // 保留批量提交前的旧列表，专门验证写入冲突。
    await network(owner).route("**/changes*", (route) => route.abort());
    await owner.getByRole("link", { name: "家庭概览" }).click();
    await expect(button(owner, "添加记事")).toBeEnabled();
    await button(owner, "添加采购记事").click();
    await owner.getByLabel("记事标题").fill("取水果");
    await owner.getByLabel("安排时间").fill("18:15");
    await owner.getByLabel("重复安排").selectOption("5");
    await owner.getByLabel("负责人", { exact: true }).selectOption({ label: "小满" });
    await button(owner, "添加 5 次").click();
    await expect(button(owner, "编辑记事：取水果")).toBeVisible();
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

    // 第 2、4 次是小满的轮值，第 5 次同钟点但由小雨负责。
    const overlaps = dialog.getByRole("status").filter({ hasText: "取水果" });
    await expect(overlaps).toHaveCount(2);
    await expect(overlaps).toContainText(["小满", "小满"]);
    await checks.first().click();
    await expect(overlaps).toHaveCount(1);
    await member.reload();
    await button(member, "全部安排").click();
    const last = member.getByRole("checkbox", { name: /钢琴课.*5\/5/ });
    await last.click();
    await expect(last).toBeChecked();

    // 确认冲突后如果读取最新列表失败，不能让用户误把本地快照当成新安排。
    await network(owner).route("**/tasks", (route) => route.abort(), { times: 1 });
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

    await network(owner).route("**/tasks/weekly-time", async (route) => {
      const response = await route.fetch({ url: stackApi() + new URL(route.request().url()).pathname });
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

    await switchLanguage(owner, "en");
    await button(owner, "Edit task: 钢琴课").first().click();
    await dialog.getByLabel("Edit scope").selectOption("series");
    await expect(dialog.getByRole("checkbox")).toHaveCount(4);
  } finally {
    await member.close();
  }
});

test("批量改时按范围和勾选预览其他安排，清空后隐藏，有提示仍可保存", async ({ page }) => {
  await login(page, "time-preview@example.test");
  await createHome(page);

  for (const [category, title, time] of [["采购", "取水果", "18:15"], ["孩子", "接孩子", "16:30"]]) {
    await button(page, "添加" + category + "记事").click();
    await page.getByLabel("记事标题").fill(title);
    await page.getByLabel("安排时间").fill(time);
    await page.getByLabel("负责人", { exact: true }).selectOption({ label: "小雨（我）" });
    await page.getByLabel("重复安排").selectOption("3");
    await button(page, "添加 3 次").click();
    await expect(button(page, "编辑记事：" + title)).toBeVisible();
  }

  await button(page, "全部安排").click();
  const rows = button(page, "编辑记事：接孩子");
  await rows.nth(1).click();
  const dialog = page.getByRole("dialog");
  const scope = dialog.getByLabel("修改范围");
  await scope.selectOption("following");
  const time = dialog.locator('input[type="time"]:visible');
  const notices = dialog.getByRole("status").filter({ hasText: "取水果" });
  await expect(notices).toHaveCount(0);
  await time.fill("18:15");
  await expect(notices).toHaveCount(2);
  await scope.selectOption("series");
  await expect(notices).toHaveCount(3);
  await dialog.getByRole("checkbox").nth(1).click();
  await expect(notices).toHaveCount(2);
  await button(page, "清空时间").click();
  await expect(notices).toHaveCount(0);
  await time.fill("18:15");
  await expect(notices).toHaveCount(2);
  await button(page, "确认修改 2 次").click();
  await expect(rows).toContainText(["18:15", "16:30", "18:15"]);
});

test("两次安排单独改到同一天后，只有一起改到新时间才互相提示", async ({ page }) => {
  await login(page, "time-same-day@example.test");
  await createHome(page);
  await button(page, "添加孩子记事").click();
  await page.getByLabel("记事标题").fill("上课");
  await expect(page.getByLabel("安排日期")).not.toHaveValue("");
  const firstDate = await page.getByLabel("安排日期").inputValue();
  await page.getByLabel("安排时间").fill("08:30");
  await page.getByLabel("负责人", { exact: true }).selectOption({ label: "小雨（我）" });
  await page.getByLabel("重复安排").selectOption("2");
  await button(page, "添加 2 次").click();
  const rows = button(page, "编辑记事：上课");
  await expect(rows).toHaveCount(1);
  await button(page, "全部安排").click();
  await rows.nth(1).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("安排日期").fill(firstDate);
  await dialog.getByLabel("安排时间").fill("09:30");
  await button(page, "确认修改").click();
  await expect(dialog).toBeHidden();

  await rows.first().click();
  await dialog.getByLabel("修改范围").selectOption("series");
  await dialog.locator('input[type="time"]:visible').fill("10:30");
  const notices = dialog.getByRole("status").filter({ hasText: "上课" });
  await expect(notices).toHaveCount(0);
  const edited = dialog.getByRole("checkbox").nth(1);
  await expect(edited).not.toBeChecked();
  await edited.click();
  await expect(notices).toHaveCount(2);
  await expect(notices.first()).toContainText("10:30");
  await edited.click();
  await expect(notices).toHaveCount(0);
});
