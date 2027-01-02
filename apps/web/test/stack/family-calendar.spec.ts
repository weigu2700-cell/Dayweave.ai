import { checkCalendarDraft, nextWeek } from "@dayweave/workspace/test/calendar";
import { expect, test } from "../fixtures/client";
import { button, createHome, invite, joinHome, login } from "./family-helpers";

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
  await button(page, "月视图").click();
  const day = page.locator('[data-date][aria-current="date"]');
  await expect(day).toContainText("读书");
  await expect(day).toContainText("练习听力");
  await day.click();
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
  await checkCalendarDraft(page);
  await page.getByLabel("结束时间").fill("08:30");
  await button(page, "添加记事").click();
  await expect(button(page, "编辑记事：早餐")).toContainText("08:00–08:30");
});

test("家人占用已推荐的空档后旧建议失效，隐藏该成员也不能推荐冲突时间", async ({
  page: owner,
  newPage,
}) => {
  const now = new Date();
  await owner.clock.setFixedTime(now);
  await login(owner, "slot-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  await owner.getByRole("link", { name: "家庭概览" }).click();
  const member = await newPage();

  try {
    await member.clock.setFixedTime(now);
    await login(member, "slot-member@example.test");
    await joinHome(member, code);
    const date = await nextWeek(owner);
    await button(owner, "找共同空档").click();
    const original = button(owner, "08:00–08:30 · 预填草稿");
    await expect(original).toBeVisible();

    await expect(button(member, "添加记事")).toBeEnabled();
    await member.getByLabel("记事标题").fill("送孩子上学");
    await member.getByLabel("安排日期").fill(date);
    await member.getByLabel("安排时间").fill("08:15");
    await member.getByLabel("结束时间", { exact: true }).fill("09:00");
    await member.getByLabel("负责人", { exact: true }).selectOption({ label: "小满（我）" });
    await button(member, "添加记事").click();
    await expect(owner.getByText("这段时间已被占用，请重新查找。")).toBeVisible();
    await expect(original).toHaveCount(0);

    const appointment = button(owner, "小满 · 08:15–09:00 · 送孩子上学");
    await expect(appointment).toBeVisible();
    await owner.getByRole("region", { name: "家庭日历" })
      .getByRole("button", { name: "小满", exact: true }).click();
    await expect(appointment).toHaveCount(0);
    await button(owner, "找共同空档").click();
    await expect(button(owner, "09:00–09:30 · 预填草稿")).toBeVisible();
    await button(owner, "换个时间").click();
    await button(owner, "09:30–10:00 · 预填草稿").click();
    await expect(owner.getByLabel("安排日期")).toHaveValue(date);
    await expect(owner.getByLabel("安排时间")).toHaveValue("09:30");
    await expect(owner.getByLabel("结束时间", { exact: true })).toHaveValue("10:00");
  } finally {
    await member.close();
  }
});
