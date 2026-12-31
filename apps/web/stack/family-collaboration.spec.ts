import { expect, test, type Page } from "@playwright/test";
import { button, createHome, heading, invite, joinHome, login } from "./family-helpers";

test("撤销后原邀请码无法加入，刷新后仍无家庭", async ({ page: owner, browser }) => {
  await login(owner, "revoke@example.test");
  await createHome(owner);
  const code = await invite(owner);
  await button(owner, "关闭").click();
  await button(owner, "查看有效邀请").click();
  await button(owner, "撤销邀请").click();
  await button(owner, "确认撤销").click();
  await expect(owner.getByText("暂无有效邀请")).toBeVisible();
  const guest = await browser.newPage({ locale: "zh-CN" });

  try {
    await login(guest, "guest@example.test");
    await joinHome(guest, code);
    await expect(guest.getByText("邀请已失效，请索取新邀请码。")).toBeVisible();
    await guest.reload();
    await expect(heading(guest, "还没有家庭")).toBeVisible();
  } finally {
    await guest.close();
  }
});

test("无账号成员新增、改称呼和移除后持久化", async ({ page }) => {
  await login(page, "parent@example.test");
  await createHome(page);
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: "家庭成员" }).click();
  const input = page.getByPlaceholder("家庭称呼", { exact: true });
  await button(page, "添加成员").click();
  await input.fill("小星");
  await button(page, "添加成员").click();
  const child = page.getByRole("listitem").filter({ hasText: "小星" });
  await child.getByRole("button", { name: "改称呼" }).click();
  await input.fill("小月");
  await button(page, "保存").click();
  const renamed = page.getByRole("listitem").filter({ hasText: "小月" });
  await expect(renamed).toBeVisible();
  await page.reload();
  await renamed.getByRole("button", { name: "移除" }).click();
  await button(page, "确认移除").click();
  await expect(page.getByRole("heading", { name: "家庭成员 1" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("小雨（我）")).toBeVisible();
  await expect(renamed).toHaveCount(0);
  await expect(child).toHaveCount(0);
});

test("跨月采购记事保存后可按日期查看，完成和取消会更新待办数", async ({ page }) => {
  await login(page, "calendar@example.test");
  await createHome(page);

  const date = await page.evaluate(() => {
    const today = new Date();
    return new Date(Date.UTC(today.getFullYear(), today.getMonth() + 1, 15)).toISOString().slice(0, 10);
  });

  await button(page, "下个月").click();
  const day = button(page, date + "，0 项待办");
  await day.click();
  await expect(day).toHaveAttribute("aria-pressed", "true");
  await button(page, "添加采购记事").click();
  await expect(page.getByLabel("安排日期")).toHaveValue(date);
  await page.getByLabel("记事标题").fill("买燕麦");
  await button(page, "添加记事").click();
  const pending = button(page, date + "，1 项待办");
  await expect(pending).toBeVisible();
  await page.reload();
  await button(page, "下个月").click();
  await pending.click();
  const task = page.getByRole("region", { name: "家庭采购" }).getByRole("checkbox", { name: "买燕麦" });
  await task.click();
  await expect(task).toBeChecked();
  await expect(day).toBeVisible();
  await task.click();
  await expect(task).not.toBeChecked();
  await expect(pending).toBeVisible();
});

test("模型不可用时保留手填内容，手动保存后切换家庭不会串数据", async ({ page }) => {
  await login(page, "switch@example.test");
  await createHome(page);
  const title = page.getByLabel("记事标题");
  const task = page.getByRole("checkbox", { name: "取快递" });
  await title.fill("取快递");
  const generation = page.waitForResponse((response) =>
    response.request().method() === "POST" && response.url().endsWith("/task-drafts"),
  );

  await button(page, "智能生成").click();
  expect((await generation).status()).toBe(503);
  await expect(page.getByText("未能生成，请手填或重试。")).toBeVisible();
  await expect(title).toHaveValue("取快递");
  await button(page, "添加记事").click();
  await expect(task).toBeVisible();
  await button(page, "切换家庭").click();
  await page.getByText("创建新家庭", { exact: true }).click();
  await createHome(page, "夏日小屋");
  await button(page, "全部安排").click();
  await expect(heading(page, "全部")).toBeVisible();
  await expect(task).toHaveCount(0);
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: /春日小屋/ }).click();
  await expect(heading(page, "春日小屋")).toBeVisible();
  await button(page, "搜索").click();
  await page.getByLabel("搜索安排").fill("快递");
  await expect(task).toHaveCount(1);
  await page.getByLabel("搜索安排").fill("不存在");
  await expect(task).toHaveCount(0);
});

test("双方共享记事，移除成员后拒绝其旧页面修改", async ({ page: owner, browser }) => {
  await login(owner, "host@example.test");
  await createHome(owner);
  const code = await invite(owner);
  const member = await browser.newPage({ locale: "zh-CN" });
  const task = (page: Page) => page.getByRole("checkbox", { name: "换灯泡" });

  try {
    await login(member, "helper@example.test");
    await joinHome(member, code);
    await expect(button(member, "添加记事")).toBeEnabled();
    await member.getByLabel("记事标题").fill("换灯泡");
    await button(member, "添加记事").click();
    await expect(task(member)).toBeVisible();
    await owner.getByRole("link", { name: "家庭概览" }).click();
    await button(owner, "全部安排").click();
    await task(owner).click();
    await expect(task(owner)).toBeChecked();
    await member.reload();
    await button(member, "全部安排").click();
    await expect(task(member)).toBeChecked();

    await button(owner, "切换家庭").click();
    await owner.getByRole("link", { name: "家庭成员" }).click();
    await button(owner, "移除").click();
    await button(owner, "确认移除").click();
    await expect(owner.getByRole("heading", { name: "家庭成员 1" })).toBeVisible();

    const denied = member.waitForResponse((response) =>
      response.request().method() === "PATCH" && response.url().includes("/tasks/"),
    );
    await task(member).click();
    expect((await denied).status()).toBe(404);
    await expect(member.getByText(/家庭或成员已不可访问/)).toBeVisible();
    await expect(task(member)).toHaveCount(0);
    await owner.getByRole("link", { name: "家庭概览" }).click();
    await button(owner, "全部安排").click();
    await expect(task(owner)).toBeChecked();
  } finally {
    await member.close();
  }
});

test("返回桌面同步家人的记事和便签，保留草稿，撤权后清除旧页面", async ({ page: owner, browser }) => {
  await login(owner, "sync-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  const member = await browser.newPage({ locale: "zh-CN" });
  const focus = () => member.evaluate(() => { window.dispatchEvent(new Event("focus")); });

  try {
    await login(member, "sync-member@example.test");
    await joinHome(member, code);
    const note = member.getByLabel("家庭便签");
    await note.fill("本地未保存");
    await member.getByLabel("记事标题").fill("晚点确认");
    await owner.getByRole("link", { name: "家庭概览" }).click();
    await owner.getByLabel("家庭便签").fill("家人留言");
    await button(owner, "保存便签").click();
    await expect(button(owner, "保存便签")).toHaveCount(0);
    await button(owner, "添加采购记事").click();
    await owner.getByLabel("记事标题").fill("取蛋糕");
    await button(owner, "添加记事").click();
    await expect(button(owner, "编辑记事：取蛋糕")).toBeVisible();
    await focus();
    await expect(member.getByText("家人留言")).toBeVisible();
    await expect(note).toHaveValue("本地未保存");
    await expect(member.getByLabel("记事标题")).toHaveValue("晚点确认");
    await button(member, "编辑记事：取蛋糕").click();
    await expect(member.getByRole("dialog")).toBeVisible();

    await button(owner, "切换家庭").click();
    await owner.getByRole("link", { name: "家庭成员" }).click();
    await button(owner, "移除").click();
    await button(owner, "确认移除").click();
    await expect(heading(owner, "家庭成员 1")).toBeVisible();
    await focus();
    await expect(member.getByText(/家庭或成员已不可访问/)).toBeVisible();
    await expect(member.locator("[data-desk]")).toHaveCount(0);
    await expect(member.getByRole("dialog")).toHaveCount(0);
  } finally {
    await member.close();
  }
});
