import { expect, test } from "@playwright/test";
import { button, createHome, heading, login } from "./family-helpers";

test("无家庭也能安排个人计划，丢响应重试不重复，退出后其他账号看不到", async ({ page }) => {
  await login(page, "private-one@example.test");
  await page.getByRole("link", { name: /个人空间/ }).click();
  await expect(heading(page, "个人空间")).toBeVisible();
  await expect(page.getByText("还没有个人计划")).toBeVisible();
  const title = "准备钢琴考级";
  const field = page.getByLabel("标题", { exact: true });
  const plan = page.getByRole("checkbox", { name: title });
  await field.fill(title);
  await expect(page.getByLabel("安排时间")).toBeDisabled();
  await page.getByLabel("安排日期").fill("2028-02-29");
  await page.getByLabel("安排时间").fill("17:30");

  await page.route("**/personal-plans", async (route) => {
    if (route.request().method() !== "POST") {
      return route.fallback();
    }

    const response = await route.fetch({ url: process.env.STACK_API + "/api/personal-plans" });
    expect(response.status()).toBe(201);
    await route.abort();
  }, { times: 1 });

  await button(page, "添加计划").click();
  await button(page, "重试保存").click();
  await expect(plan).toHaveCount(1);
  await plan.click();
  await expect(plan).toBeChecked();
  await expect(plan).toBeEnabled();
  await page.reload();
  await expect(plan).toBeChecked();
  await expect(page.getByText("2028-02-29 17:30")).toBeVisible();
  await plan.click();
  await expect(plan).not.toBeChecked();
  await expect(plan).toBeEnabled();
  await field.fill("不应带回的草稿");
  await page.getByRole("link", { name: "返回我的家庭" }).click();
  await expect(heading(page, "还没有家庭")).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
  await createHome(page);
  await expect(page.getByText(title)).toHaveCount(0);
  await page.getByRole("link", { name: "个人", exact: true }).click();
  await expect(plan).not.toBeChecked();
  await expect(field).toHaveValue("");
  await button(page, "退出登录").click();
  await expect(page).toHaveURL("/login");
  await login(page, "private-two@example.test");
  await page.getByRole("link", { name: /个人空间/ }).click();
  await expect(page.getByText("还没有个人计划")).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
});
