import { expect, test, address, network } from "../fixtures/client";
import { button, createHome, heading, login, stackApi } from "./family-helpers";

test("无家庭也能安排个人计划，丢响应重试不重复，退出后其他账号看不到", async ({ page }) => {
  await login(page, "private-one@example.test");
  await expect(heading(page, "个人空间")).toBeVisible();
  await expect(page.getByText("还没有个人计划")).toBeVisible();
  const title = "准备钢琴考级";
  const field = page.getByLabel("标题", { exact: true });
  const plan = page.getByRole("checkbox", { name: title });
  await button(page, "全部安排").click();
  await field.fill(title);
  await expect(page.getByLabel("安排时间")).toBeDisabled();
  await page.getByLabel("安排日期").fill("2028-02-29");
  await page.getByLabel("安排时间").fill("17:30");

  await network(page).route("**/personal-plans", async (route) => {
    if (route.request().method() !== "POST") {
      return route.fallback();
    }

    const response = await route.fetch({ url: stackApi() + "/api/personal-plans" });
    await expect(button(page, "目标")).toBeDisabled();
    expect(response.status()).toBe(201);
    await route.abort();
  }, { times: 1 });

  await button(page, "添加计划").click();
  await button(page, "重试保存").click();
  await expect(plan).toHaveCount(1);
  await plan.click();
  await page.getByRole("button", { name: /^已完成/ }).click();
  await expect(plan).toBeChecked();
  await expect(plan).toBeEnabled();
  await page.reload();
  await page.getByRole("button", { name: /^已完成/ }).click();
  await expect(plan).toBeChecked();
  await expect(page.getByRole("listitem").filter({ has: plan })).toContainText(/17:30.*2028-02-29/);
  await plan.click();
  await page.getByRole("button", { name: /^全部未完成/ }).click();
  await expect(plan).not.toBeChecked();
  await expect(plan).toBeEnabled();
  await field.fill("不应带回的草稿");
  await createHome(page);
  await expect(page.getByText(title)).toHaveCount(0);
  await page.getByRole("link", { name: "个人", exact: true }).click();
  await button(page, "全部安排").click();
  await expect(plan).not.toBeChecked();
  await expect(field).toHaveValue("");
  await button(page, "退出登录").click();
  await expect(page).toHaveURL(address("/login"));
  await expect(page.getByText(title)).toHaveCount(0);
  await login(page, "private-two@example.test");
  await expect(page.getByText("还没有个人计划")).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
});

test("个人计划编辑冲突保留草稿，核对后可清空日期、取消删除和恢复", async ({ page }) => {
  await login(page, "private-edit@example.test");
  await button(page, "全部安排").click();
  await page.getByLabel("标题", { exact: true }).fill("练琴");
  await page.getByLabel("安排日期").fill("2028-02-29");
  await page.getByLabel("安排时间").fill("17:30");
  await button(page, "添加计划").click();
  await button(page, "编辑计划：练琴").click();
  const dialog = page.getByRole("dialog");
  const title = dialog.getByLabel("标题", { exact: true });
  await expect(title).toBeFocused();
  await title.fill("练习和弦");
  await dialog.getByLabel("安排日期").fill("");
  await expect(dialog.getByLabel("安排时间")).toHaveValue("");

  // 让同账号另一份修改先落库，再提交仍持有旧版本的表单。
  await network(page).route("**/personal-plans/*", async (route) => {
    const url = stackApi() + new URL(route.request().url()).pathname;
    const saved = await route.fetch({ url, postData: { version: 1, title: "练习音阶", date: null, time: null } });
    expect(saved.status()).toBe(200);
    await route.fallback();
  }, { times: 1 });

  await button(page, "保存修改").click();
  await expect(dialog).toContainText("练习音阶");
  await expect(title).toHaveValue("练习和弦");
  await button(page, "核对最新版本").click();
  await button(page, "保存修改").click();
  await expect(dialog).toBeHidden();
  const plan = page.getByRole("checkbox", { name: "练习和弦" });
  await plan.click();
  await page.getByRole("button", { name: /^已完成/ }).click();
  await expect(plan).toBeChecked();
  await button(page, "更多：练习和弦").click();
  await button(page, "移入回收站").click();
  await button(page, "取消").click();
  await expect(plan).toBeChecked();
  await button(page, "移入回收站").click();
  await button(page, "确认删除").click();
  await expect(plan).toHaveCount(0);
  await button(page, "回收站").click();
  await expect(dialog).toContainText("练习和弦");
  await button(page, "恢复").click();
  await expect(dialog.getByText("练习和弦")).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: /^已完成/ }).click();
  await expect(plan).toBeChecked();
  await expect(page.getByRole("listitem").filter({ has: plan })).toContainText("稍后安排");
});

test("回收站保持打开时按服务端剩余时间隐藏到期计划，回到页面重新核对", async ({ page }) => {
  await login(page, "private-expiry@example.test");
  const item = {
    planId: crypto.randomUUID(), title: "即将过期", date: null, time: null, completed: false,
    version: 2, trashedAt: new Date().toISOString(), remainingMs: 1500,
  };
  let first = true;

  await network(page).route("**/personal-plans/trash", async (route) => {
    const json = first ? [item] : [{ ...item, title: "另一台设备删除的计划", remainingMs: 2592000000 }];
    first = false;
    await route.fulfill({ json });
  });

  await button(page, "回收站").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(item.title);
  await expect(dialog).toContainText("回收站为空");
  await expect(button(page, "恢复")).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(dialog).toContainText("另一台设备删除的计划");
});

test("从今天连续录入，快捷改期保留钟点，完成可撤销，过期撤销不能覆盖新进度", async ({ page }) => {
  await page.clock.install();
  await login(page, "today-plan@example.test");
  const input = page.getByLabel("标题", { exact: true });
  const plan = page.getByRole("checkbox", { name: "练习视唱" });
  await input.fill("练习视唱");
  await page.getByLabel("安排时间").fill("16:30");
  let posts = 0;

  network(page).on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/personal-plans")) {
      posts++;
    }
  });

  const composing = await input.evaluate((el) => el.dispatchEvent(new KeyboardEvent("keydown", {
    key: "Enter", keyCode: 229, bubbles: true, cancelable: true,
  })));
  expect(composing).toBe(false);
  expect(posts).toBe(0);
  await input.press("Enter");
  await expect(input).toBeFocused();
  await expect(plan).toBeVisible();
  await button(page, "改期：练习视唱").click();
  await button(page, "改到明天").click();
  await expect(plan).toHaveCount(0);
  await expect(page.getByRole("button", { name: /明天 16:30.*练习视唱/ })).toBeVisible();
  await button(page, "撤销修改").click();
  await expect(plan).toBeVisible();
  expect(posts).toBe(1);

  await network(page).route("**/api/plan-shares", async (route) => {
    const response = await route.fetch({ url: stackApi() + "/api/plan-shares" });
    const refreshed = network(page).waitForResponse("**/api/plan-shares");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await refreshed;
    await expect(page.getByText("今天的计划已完成")).toBeVisible();
    await page.clock.fastForward(9000);
    await route.fulfill({ response });
  }, { times: 1 });

  await plan.click();
  await expect(page.getByText("今天的计划已完成")).toBeVisible();
  await button(page, "撤销修改").click();
  await expect(plan).toBeVisible();
  await button(page, "改期：练习视唱").click();
  await page.getByRole("dialog").getByRole("button", { name: "稍后安排" }).click();
  await expect(plan).toHaveCount(0);

  await network(page).route("**/api/personal-plans/*", async (route) => {
    const url = stackApi() + new URL(route.request().url()).pathname;
    const saved = await route.fetch({ url, postData: { version: 6, completed: true } });
    expect(saved.status()).toBe(200);
    await route.fallback();
  }, { times: 1 });

  await button(page, "撤销修改").click();
  await expect(page.locator("[data-space]").getByRole("alert")).toContainText(/计划已变更.*练习视唱.*稍后安排.*已完成/);
  await page.getByRole("button", { name: /^已完成/ }).click();
  await expect(plan).toBeChecked();
});

test("取消编辑时放弃标题和改期，刷新仍保留原计划的日期与钟点", async ({ page }) => {
  await login(page, "discard-plan@example.test");
  await button(page, "全部安排").click();
  await page.getByLabel("标题", { exact: true }).fill("复习日语");
  await page.getByLabel("安排日期").fill("2028-02-29");
  await page.getByLabel("安排时间").fill("21:15");
  await button(page, "添加计划").click();
  const edit = button(page, "编辑计划：复习日语");
  await edit.click();
  const dialog = page.getByRole("dialog");
  const title = dialog.getByLabel("标题", { exact: true });
  await title.fill("临时改名");
  await dialog.getByLabel("安排日期").fill("");
  await expect(dialog.getByLabel("安排时间")).toHaveValue("");
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await button(page, "全部安排").click();
  await edit.click();
  await expect(title).toHaveValue("复习日语");
  await expect(dialog.getByLabel("安排日期")).toHaveValue("2028-02-29");
  await expect(dialog.getByLabel("安排时间")).toHaveValue("21:15");
});
