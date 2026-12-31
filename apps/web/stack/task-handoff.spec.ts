import { expect, test } from "@playwright/test";
import { button, createHome, invite, joinHome, login } from "./family-helpers";

test("接送在确认前仍由本人负责，拒绝后可重发，确认只换本次", async ({ page: owner, browser }) => {
  await login(owner, "handoff-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  const member = await browser.newPage({ locale: "zh-CN" });

  try {
    await login(member, "handoff-member@example.test");
    await joinHome(member, code);
    await expect(button(member, "添加记事")).toBeEnabled();
    await owner.getByRole("link", { name: "家庭概览" }).click();
    await expect(button(owner, "添加记事")).toBeEnabled();
    await button(owner, "添加孩子记事").click();
    await owner.getByLabel("记事标题").fill("去琴房接小星");
    await owner.getByLabel("安排时间").fill("17:30");
    await owner.getByLabel("负责人", { exact: true }).selectOption({ label: "小雨（我）" });
    await owner.getByLabel("重复安排").selectOption("2");
    await button(owner, "添加 2 次").click();
    const title = "编辑记事：去琴房接小星";

    for (const reply of ["拒绝", "接手"]) {
      await button(owner, title).click();
      await button(owner, "请求接手").click();
      await owner.getByLabel("接手人", { exact: true }).selectOption({ label: "小满" });
      await button(owner, "发送请求").click();
      await expect(owner.getByText("等待 小满 回复")).toBeVisible();
      await expect(owner.getByTitle("去琴房接小星的负责人：小雨")).toBeVisible();
      await button(owner, "待协调").click();
      await expect(owner.getByRole("region", { name: "我发起的" })).toContainText("等待 小满 回复");
      await owner.getByRole("button", { name: /^今天/ }).click();
      await expect(owner.getByText("等待 小满 回复")).toBeVisible();
      await member.evaluate(() => window.dispatchEvent(new Event("focus")));
      await member.getByRole("button", { name: /待协调\s*1/ }).click();
      await member.getByRole("button", { name: /去琴房接小星.*小雨 请我接手/ }).click();
      await expect(member.getByRole("dialog")).toContainText("小雨 仍负责");
      await button(member, reply).click();
      await expect(member.getByText("暂无待协调的交接")).toBeVisible();
      await owner.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(owner.getByText("等待 小满 回复")).toHaveCount(0);
    }

    await button(owner, "全部安排").click();
    await expect(button(owner, title)).toContainText(["小满", "小雨"]);
  } finally {
    await member.close();
  }
});
