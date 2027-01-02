import { expect, type Page } from "playwright/test";

export async function nextWeek(page: Page) {
  await page.getByRole("button", { name: "家庭日历", exact: true }).click();
  const week = page.getByRole("region", { name: "家庭日历" });
  await expect(week).toBeVisible();
  const next = week.getByRole("button", { name: /^\d{4}-\d\d-\d\d$/ }).last();
  const date = await next.getAttribute("aria-label");

  if (!date) {
    throw new Error("缺少下周日期");
  }

  await next.click();
  return date;
}

// 从空家庭首页开始。保留校验失败的草稿，供全栈测试继续修正并保存。
export async function checkCalendarDraft(page: Page) {
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const date = await nextWeek(page);
  const week = page.getByRole("region", { name: "家庭日历" });
  const selectedDay = await week.getByRole("heading").innerText();
  await button("成员视图").click();
  await button("家庭首页").click();
  await button("家庭日历").click();
  await expect(week.getByRole("heading")).toHaveText(selectedDay);
  await expect(button("成员视图")).toHaveAttribute("aria-pressed", "true");
  await button("周视图").click();
  await expect(button("找共同空档")).toBeEnabled();
  await button("找共同空档").click();
  await expect(button("30 分钟")).toHaveAttribute("aria-pressed", "true");
  await button("60 分钟").click();
  await expect(button("08:00–09:00 · 预填草稿")).toBeVisible();
  await button("120 分钟").click();
  await expect(button("08:00–10:00 · 预填草稿")).toBeVisible();
  await button("30 分钟").click();
  await button("08:00–08:30 · 预填草稿").click();
  await expect(page.getByLabel("安排日期")).toHaveValue(date);
  await expect(page.getByLabel("安排时间")).toHaveValue("08:00");
  await expect(page.getByLabel("结束时间")).toHaveValue("08:30");
  await page.getByLabel("记事标题").fill("早餐");
  await page.getByLabel("结束时间").fill("07:30");
  await button("添加记事").click();
  await expect(
    page.getByText("结束时间须晚于开始时间，并在同一天。"),
  ).toBeVisible();
}
