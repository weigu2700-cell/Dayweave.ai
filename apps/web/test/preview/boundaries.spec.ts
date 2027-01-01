import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("同一成员两段安排内的时点只提示一次冲突", async ({ page }) => {
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "编辑记事：收阳台上的衣服" }).click();
  await dialog.getByLabel("安排时间").fill("16:45");
  await dialog.getByLabel("负责人", { exact: true }).selectOption({ index: 1 });
  await dialog.getByRole("button", { name: "确认修改" }).click();
  await page.getByRole("button", { name: "家庭日历" }).click();
  await page.getByRole("button", { name: "5 项安排" }).hover();
  const point = dialog.getByRole("button", { name: /收阳台上的衣服/ });
  await expect(point.getByText("时间冲突 16:45", { exact: true })).toHaveCount(1);
});

test("昵称按 Unicode 码点限制长度", async ({ page }) => {
  await page.getByRole("button", { name: "个人中心" }).click();
  const input = page.getByRole("dialog").getByLabel("昵称");
  const name = "🐟".repeat(50);
  await input.fill(name);
  await expect(input).toHaveValue(name);
  await input.fill(name + "🐟");
  await expect(input).toHaveValue(name);
});
