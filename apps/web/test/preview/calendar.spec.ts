import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 800, height: 720 } });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "家庭日历" }).click();
});

test("只看待认领，翻到空白日期并往返首页后仍保留筛选", async ({ page }) => {
  const calendar = page.getByRole("region", { name: "家庭日历" });
  const button = (name: string) => calendar.getByRole("button", { name, exact: true }).first();
  await button("成员视图").click();

  for (const name of ["小林", "陈晨", "外婆", "阿满"]) {
    await button(name).click();
  }

  await button("2026-12-31").click();
  await page.getByRole("button", { name: "家庭首页" }).click();
  await page.getByRole("button", { name: "家庭日历" }).click();
  await expect(button("成员视图")).toHaveAttribute("aria-pressed", "true");
  await expect(calendar.getByRole("heading")).toHaveText("2026年12月31日");
  await expect(button("待认领")).toHaveAttribute("aria-pressed", "true");
  await expect(button("小林")).toHaveAttribute("aria-pressed", "false");
  await button("小林").click();
  await expect(button("小林")).toHaveAttribute("aria-pressed", "true");
});

test("从折叠安排改期和转交后解除冲突，首页仍能读回长标题", async ({ page }) => {
  const calendar = page.getByRole("region", { name: "家庭日历" });
  const dialog = page.getByRole("dialog");
  const title = "一起去公园".repeat(10);
  await calendar.getByRole("button", { name: "4 项安排" }).hover();
  await expect(dialog.getByText(/16:30–17:00/).first()).toBeVisible();
  await dialog.getByRole("button", { name: /项目讨论/ }).click();
  await dialog.getByLabel("记事标题").fill(title);
  await dialog.getByLabel("安排时间").fill("13:00");
  await dialog.getByLabel("结束时间", { exact: true }).fill("14:00");
  await dialog.getByLabel("负责人", { exact: true }).selectOption({ label: "陈晨" });
  await dialog.getByRole("button", { name: "确认修改" }).click();
  await expect(calendar.getByRole("button", { name: /陈晨 · 13:00–14:00/ })).toBeVisible();
  await calendar.getByRole("button", { name: /接阿满放学/ }).hover();
  await expect(dialog).toContainText("接阿满放学");
  await expect(dialog).not.toContainText("冲突");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "家庭首页" }).click();
  await page.getByRole("button", { name: "编辑记事：" + title }).click();
  await expect(dialog.getByLabel("记事标题")).toHaveValue(title);
});

test("从周历预填开始结束时间，指定家人后每周各存一次", async ({ page }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("2027-01-06").click();
  await button("找共同空档").click();
  await button("周视图").click();
  await button("08:00–08:30 · 预填草稿").click();
  await page.getByLabel("记事标题").fill("晨间散步");
  await page.getByLabel("负责人", { exact: true }).selectOption({ label: "外婆" });
  await page.getByLabel("重复安排").selectOption("2");
  await button("添加 2 次").click();
  await expect(button("编辑记事：晨间散步")).toBeVisible();
  await button("家庭日历").click();
  const walk = button("外婆 · 08:00–08:30 · 晨间散步");
  await expect(walk).toBeVisible();
  await button("2027-01-13").click();
  await expect(walk).toBeVisible();
});

test("从首页显式定位到周历时切回周视图", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
  await button("成员视图").click();
  await expect(button("成员视图")).toHaveAttribute("aria-pressed", "true");
  await button("家庭首页").click();
  await button("定位到周历").click();
  await expect(button("周视图")).toHaveAttribute("aria-pressed", "true");
});

test("月历按成员折叠未完成日程，跨年翻月后用键盘进入当天", async ({ page }) => {
  const calendar = page.getByRole("region", { name: "家庭日历" });
  const button = (name: string) => calendar.getByRole("button", { name, exact: true });
  const day = (date: string) => calendar.locator(`[data-date="${date}"]`);
  await button("月视图").click();
  const today = day("2026-12-30");
  await expect(today).toContainText(/收阳台上的衣服.*阿满的手工课.*\+\s*6/);
  await expect(today).not.toContainText("项目讨论");
  await button("外婆").click();
  await expect(today).not.toContainText("收阳台上的衣服");
  await expect(today).toContainText(/\+\s*5/);
  await button("下个月").click();
  await expect(day("2027-01-02")).toContainText("去湖边野餐");
  await button("上个月").click();
  await today.press("ArrowRight");
  await expect(day("2026-12-31")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(day("2027-01-01")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(button("成员视图")).toHaveAttribute("aria-pressed", "true");
  await expect(calendar.getByRole("heading")).toHaveText("2026年12月31日");
  await expect(button("外婆")).toHaveAttribute("aria-pressed", "false");
});

test("时长变化时重新避开隐藏成员的安排，预填完整连续时段", async ({ page }) => {
  const calendar = page.getByRole("region", { name: "家庭日历" });
  const button = (name: string) => calendar.getByRole("button", { name, exact: true });
  await button("成员视图").click();
  await button("2026-12-31").click();
  await button("陈晨").first().click();
  await button("阿满").first().click();
  await button("找共同空档").click();
  await expect(button("08:00–08:30 · 预填草稿")).toBeVisible();
  await button("90 分钟").click();
  await expect(button("90 分钟")).toHaveAttribute("aria-pressed", "true");
  await expect(button("08:00–08:30 · 预填草稿")).toHaveCount(0);
  await button("90 分钟").click();
  await button("09:30–11:00 · 预填草稿").click();
  await expect(page.getByLabel("安排日期")).toHaveValue("2026-12-31");
  await expect(page.getByLabel("安排时间")).toHaveValue("09:30");
  await expect(page.getByLabel("结束时间", { exact: true })).toHaveValue("11:00");
});

test("找不到两小时连续空档时说明缺口，缩短后才能预填", async ({ page }) => {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("2027-01-06").click();
  await button("找共同空档").click();
  await button("08:00–08:30 · 预填草稿").click();
  await page.getByLabel("记事标题").fill("全天培训");
  await page.getByLabel("安排时间").fill("09:30");
  await page.getByLabel("结束时间", { exact: true }).fill("18:30");
  await button("添加记事").click();
  await expect(button("编辑记事：全天培训")).toBeVisible();
  await button("家庭日历").click();
  await button("找共同空档").click();
  await button("120 分钟").click();
  await expect(page.getByText("最长连续空档 90 分钟，还差 30 分钟。")).toBeVisible();
  await expect(page.getByRole("button", { name: /预填草稿/ })).toHaveCount(0);
  await button("90 分钟").click();
  await expect(button("08:00–09:30 · 预填草稿")).toBeVisible();
});
