import { expect, test } from "../fixtures/client";
import { button, createHome, invite, joinHome, login } from "./family-helpers";

test("消息已读后仍待协调，从原详情接受交接，发起人收到结果", async ({ page: owner, newPage }) => {
  await login(owner, "notify-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  const member = await newPage();

  try {
    await login(member, "notify-member@example.test");
    await joinHome(member, code);
    await expect(button(member, "添加记事")).toBeEnabled();
    await member.getByLabel("记事标题").fill("保留这份草稿");
    await owner.getByRole("link", { name: "家庭概览" }).click();
    await button(owner, "添加孩子记事").click();
    await owner.getByLabel("记事标题").fill("接孩子");
    await owner.getByLabel("安排时间").fill("17:30");
    await owner.getByLabel("负责人", { exact: true }).selectOption({ label: "小雨（我）" });
    await button(owner, "添加记事").click();
    await button(owner, "编辑记事：接孩子").click();
    await button(owner, "请求接手").click();
    await owner.getByLabel("接手人", { exact: true }).selectOption({ label: "小满" });
    await button(owner, "发送请求").click();
    await expect(owner.getByText("等待 小满 回复")).toBeVisible();

    await member.evaluate(() => window.dispatchEvent(new Event("focus")));
    const bell = button(member, "消息中心");
    await expect(bell).toContainText("1");
    await bell.click();
    const inbox = member.getByRole("region", { name: "消息中心" });
    await expect(inbox).toContainText("接孩子");
    await expect(bell).toContainText("1");
    const unread = inbox.getByRole("button", { name: "未读", exact: true });
    await unread.click();
    await button(member, "查看交接").press("Enter");
    const dialog = member.getByRole("dialog");
    await expect(dialog).toContainText("小雨 仍负责");
    await member.evaluate(() => window.dispatchEvent(new Event("offline")));
    await expect(dialog).toContainText("暂时无法同步消息");
    await expect(button(member, "接手")).toHaveCount(0);
    await member.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(dialog).toContainText("小雨 仍负责");
    await member.keyboard.press("Escape");
    await expect(unread).toBeFocused();
    await expect(inbox.getByText("都看过了")).toBeVisible();
    await expect(inbox).toBeVisible();
    await expect(bell).not.toContainText("1");
    await expect(member.getByRole("button", { name: /待协调\s*1/ })).toBeVisible();
    await inbox.getByRole("button", { name: "全部", exact: true }).click();
    await button(member, "查看交接").click();
    await button(member, "接手").click();
    await expect(dialog).toHaveCount(0);
    await owner.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(button(owner, "消息中心")).toContainText("1");
    await button(owner, "消息中心").click();
    await expect(owner.getByRole("region", { name: "消息中心" })).toContainText("小满已接手");
    await bell.click();
    await expect(inbox).toHaveCount(0);
    await expect(member.getByLabel("记事标题")).toHaveValue("保留这份草稿");
  } finally {
    await member.close();
  }
});
