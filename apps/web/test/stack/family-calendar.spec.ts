import { expect, test } from "@playwright/test";
import { button, createHome, login } from "./family-helpers";

test("家庭首页与周历共用区间，保留草稿并可撤销清除结束时间", async ({
  page,
}) => {
  await login(page, "week-view@example.test");
  await createHome(page);

  for (const [title, start, end] of [
    ["读书", "09:00", "10:00"],
    ["练习听力", "09:30", "12:00"],
  ]) {
    await button(page, "添加孩子记事").click();
    await page.getByLabel("记事标题").fill(title);
    await page.getByLabel("安排时间").fill(start);
    await page.getByLabel("结束时间", { exact: true }).fill(end);
    await page
      .getByLabel("负责人", { exact: true })
      .selectOption({ label: "小雨（我）" });
    await button(page, "添加记事").click();
    await expect(button(page, "编辑记事：" + title)).toBeVisible();
  }

  await page.getByLabel("记事标题").fill("保留我的草稿");
  await button(page, "家庭日历").click();
  await expect(button(page, "周视图")).toHaveAttribute("aria-pressed", "true");
  const group = button(page, "2 项安排");
  await group.hover();
  const popup = page.getByRole("dialog");
  await expect(popup).toContainText("09:30–10:00");
  await popup.getByRole("button", { name: /读书/ }).click();
  const end = popup.getByLabel("结束时间", { exact: true });
  await expect(end).toHaveValue("10:00");
  await end.fill("");
  await button(page, "确认修改").click();
  await button(page, "撤销修改").click();
  await expect(group).toBeVisible();
  await button(page, "成员视图").click();
  await expect(button(page, "成员视图")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "家庭首页").click();
  await expect(page.getByLabel("记事标题")).toHaveValue("保留我的草稿");
  await page.reload();
  await button(page, "编辑记事：读书").click();
  await expect(end).toHaveValue("10:00");
});

test("周历建议只预填，手工核对保存后才创建家庭记事", async ({ page }) => {
  await login(page, "slot@example.test");
  await createHome(page);
  await button(page, "家庭日历").click();
  const week = page.getByRole("region", { name: "家庭日历" });
  await week
    .getByRole("button", { name: /^\d{4}-\d\d-\d\d$/ })
    .last()
    .click();
  const selectedDay = await week.getByRole("heading").innerText();
  await button(page, "成员视图").click();
  await button(page, "家庭首页").click();
  await button(page, "家庭日历").click();
  await expect(week.getByRole("heading")).toHaveText(selectedDay);
  await expect(button(page, "成员视图")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "周视图").click();
  await expect(button(page, "找共同空档")).toBeEnabled();
  await button(page, "找共同空档").click();
  await button(page, "08:00–08:30 · 预填草稿").click();
  await expect(page.getByLabel("安排时间")).toHaveValue("08:00");
  await expect(page.getByLabel("结束时间")).toHaveValue("08:30");
  await page.getByLabel("记事标题").fill("早餐");
  await page.getByLabel("结束时间").fill("07:30");
  await button(page, "添加记事").click();
  await expect(
    page.getByText("结束时间须晚于开始时间，并在同一天。"),
  ).toBeVisible();
  await page.getByLabel("结束时间").fill("08:30");
  await button(page, "添加记事").click();
  await expect(button(page, "编辑记事：早餐")).toContainText("08:00–08:30");
});
