import { expect, test, type Page } from "@playwright/test";
import { button, heading, login, routeStack } from "./family-helpers";

async function waitForSave(page: Page) {
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("status")).toHaveText("已同步");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

test("同一账号在另一页重新聚焦后读回昵称和主题，切换账号不继承", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await login(page, "profile-first@example.test");

  // 浏览器为新标签页复制当前登录会话，不再申请第二个验证码。
  const opened = page.waitForEvent("popup");
  await page.evaluate(() => void window.open("about:blank"));
  const other = await opened;
  await routeStack(other);
  await other.goto("/personal");
  await expect(heading(other, "个人空间")).toBeVisible();
  await expect(other.locator("html")).toHaveAttribute("data-theme", "light");

  await page.bringToFront();
  await button(page, "个人中心").click();
  await page.getByLabel("昵称", { exact: true }).fill("林晓");
  await waitForSave(page);
  await button(page, "设置").click();
  await button(page, "深色").click();
  await waitForSave(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  await other.bringToFront();
  await other.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(other.locator("html")).toHaveAttribute("data-theme", "dark");
  await button(other, "个人中心").click();
  await expect(other.getByLabel("昵称", { exact: true })).toHaveValue("林晓");
  await other.close();

  await button(page, "退出登录").click();
  await expect(page).toHaveURL("/login");
  await login(page, "profile-second@example.test");
  await button(page, "个人中心").click();
  await expect(page.getByLabel("昵称", { exact: true })).toHaveValue("");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
