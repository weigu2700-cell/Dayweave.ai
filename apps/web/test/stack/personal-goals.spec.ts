import { expect, test, address, network } from "../fixtures/client";
import { button, login, stackApi } from "./family-helpers";

test("无家庭目标重试不重复，累计用时允许超额更正，冲突保留草稿且切换账号隔离", async ({ page }) => {
  await login(page, "study@example.test");
  await button(page, "目标").click();
  const title = "完成摄影课";
  const goal = page.getByRole("article").filter({ hasText: title });
  await page.getByLabel("目标名称").fill(title);
  await page.getByLabel("小时", { exact: true }).fill("3");
  await page.getByLabel("期限（选填）").fill("2028-02-29");

  await network(page).route("**/api/personal-goals", async (route) => {
    if (route.request().method() !== "POST") {
      return route.fallback();
    }

    const saved = await route.fetch({ url: stackApi() + "/api/personal-goals" });
    expect(saved.status()).toBe(201);
    await route.abort();
  }, { times: 1 });

  await button(page, "添加目标").click();
  await expect(page.locator("[data-space]").getByRole("alert")).toContainText("操作未确认");
  await button(page, "添加目标").click();
  await expect(goal).toHaveCount(1);
  await button(page, "更新进度").click();
  const hours = goal.getByLabel("小时", { exact: true });
  await hours.fill("1");
  await goal.getByRole("button", { name: "保存" }).click();
  await expect(goal).toContainText("剩余 2小时");
  await page.reload();
  await button(page, "目标").click();
  await expect(goal).toContainText("剩余 2小时");
  await button(page, "更新进度").click();
  await hours.fill("2");
  await button(page, "搜索").click();
  await page.getByRole("searchbox").fill("不存在");
  await expect(goal).toBeHidden();
  await button(page, "搜索").click();
  await expect(hours).toHaveValue("2");

  await network(page).route("**/api/personal-goals/*", async (route) => {
    const url = stackApi() + new URL(route.request().url()).pathname;
    const saved = await route.fetch({ url, postData: { version: 2, completedMinutes: 195 } });
    expect(saved.status()).toBe(200);
    await route.fallback();
  }, { times: 1 });

  await goal.getByRole("button", { name: "保存" }).click();
  await expect(goal).toContainText("已达标");
  await expect(goal).toContainText("3小时 15分钟");
  await expect(hours).toHaveValue("2");
  await button(page, "已核对，继续修改").click();
  await goal.getByRole("button", { name: "保存" }).click();
  await expect(goal).toContainText("剩余 1小时");
  await button(page, "退出登录").click();
  await expect(page).toHaveURL(address("/login"));
  await login(page, "second-study@example.test");
  await button(page, "目标").click();
  await expect(page.getByText("写下第一个目标", { exact: false })).toBeVisible();
  await expect(goal).toHaveCount(0);
});

test("计划读取失败时，目标仍能搜索并返回计划重试", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 800 });
  await login(page, "study-retry@example.test");
  await network(page).route("**/api/plan-shares", (route) => route.abort());
  await page.reload();
  await expect(page.locator("[data-space]").getByRole("alert")).toContainText("未能读取个人计划");
  await button(page, "切换侧栏").click();
  await button(page, "目标").click();
  await button(page, "搜索").click();
  await expect(page.getByRole("searchbox")).toBeVisible();
  await button(page, "全部安排").click();
  await network(page).unroute("**/api/plan-shares");
  await button(page, "刷新列表").click();
  await expect(button(page, "全部安排")).toBeEnabled();
});
