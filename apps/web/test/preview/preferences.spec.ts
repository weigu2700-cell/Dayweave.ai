import { expect, test } from "@playwright/test";

test("个人中心与外观偏好跨视图生效，语言切换和关闭面板不丢草稿", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const root = page.locator("html");
  await page.getByLabel("记事标题").fill("给家人订车票");
  await button("个人中心").click();
  await dialog.getByLabel("昵称").fill("林晓");
  await button("玫瑰").click();
  await dialog.getByRole("button", { name: "设置" }).click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveAttribute("data-theme", "dark");
  await dialog.getByRole("button", { name: "浅色" }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await button("青绿").click();
  await dialog.getByRole("switch").click();
  await dialog.getByLabel("默认日历视图").selectOption("members");
  await dialog.getByLabel("语言").selectOption("en");
  await expect(dialog.getByRole("heading")).toHaveText("Settings");
  await dialog.getByLabel("Language").selectOption("zh");
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("记事标题")).toHaveValue("给家人订车票");
  await page.reload();
  await expect(root).toHaveAttribute("data-accent", "teal");
  await expect(root).toHaveAttribute("data-theme", "light");
  await expect(root).toHaveAttribute("data-reduce-motion", "true");
  await button("家庭日历").click();
  await expect(button("成员视图")).toHaveAttribute("aria-pressed", "true");
  await button("个人中心").click();
  await expect(dialog.getByLabel("昵称")).toHaveValue("林晓");
  await expect(button("玫瑰")).toHaveAttribute("aria-pressed", "true");
});
