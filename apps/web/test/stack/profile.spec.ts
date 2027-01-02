import { expect, test, type Page, address, desktop, selectPage } from "../fixtures/client";
import { button, createHome, heading, login, routeStack } from "./family-helpers";

async function waitForSave(page: Page) {
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("status")).toHaveText("已同步");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

test("重新打开个人空间读回昵称和主题，切换账号不继承", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await login(page, "profile-first@example.test");

  // 桌面不允许 window.open，使用原窗口重新加载，避免复制凭据。
  let other = page;

  if (!desktop) {
    const opened = page.waitForEvent("popup");
    await page.evaluate(() => void window.open("about:blank"));
    other = await opened;
    await routeStack(other);
    await other.goto("/personal");
  }

  await expect(heading(other, "个人空间")).toBeVisible();
  await expect(other.locator("html")).toHaveAttribute("data-theme", "light");

  await selectPage(page);
  await button(page, "个人中心").click();
  await page.getByLabel("昵称", { exact: true }).fill("林晓");
  await waitForSave(page);
  await button(page, "设置").click();
  await button(page, "深色").click();
  await waitForSave(page);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  if (desktop) {
    await page.reload();
    await expect(heading(page, "个人空间")).toBeVisible();
  }

  await selectPage(other);
  await other.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(other.locator("html")).toHaveAttribute("data-theme", "dark");
  await button(other, "个人中心").click();
  await expect(other.getByLabel("昵称", { exact: true })).toHaveValue("林晓");

  if (desktop) {
    await page.keyboard.press("Escape");
  } else {
    await other.close();
  }

  await button(page, "退出登录").click();
  await expect(page).toHaveURL(address("/login"));
  await login(page, "profile-second@example.test");
  await button(page, "个人中心").click();
  await expect(page.getByLabel("昵称", { exact: true })).toHaveValue("");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("账号动效、强调色和默认日历跨刷新生效，修改设置保留家庭草稿", async ({ page }) => {
  await login(page, "preferences-sync@example.test");
  await createHome(page);
  const title = page.getByLabel("记事标题");
  await title.fill("未保存的行程");
  await button(page, "设置").click();
  const dialog = page.getByRole("dialog");
  await button(page, "青绿").click();
  await dialog.getByRole("switch").click();
  await dialog.getByLabel("默认日历视图").selectOption("members");
  await waitForSave(page);
  await expect(title).toHaveValue("未保存的行程");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-accent", "teal");
  await expect(page.locator("html")).toHaveAttribute("data-reduce-motion", "true");
  await button(page, "家庭日历").click();
  await expect(button(page, "成员视图")).toHaveAttribute("aria-pressed", "true");
});
