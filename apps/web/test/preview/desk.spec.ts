import { expect, test } from "@playwright/test";

test("演示页无需登录即可加载家庭工作台和示例记事", async ({ page }) => {
  await page.goto("/");
  const desk = page.locator("[data-desk]");
  await expect(desk.getByText("阿满的手工课", { exact: true }).first()).toBeVisible();
});
