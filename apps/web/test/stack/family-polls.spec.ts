import { expect, test, type Page } from "@playwright/test";
import { switchLanguage } from "../fixtures/profile";
import { button, createHome, invite, joinHome, login } from "./family-helpers";

const focusDesk = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("focus")));
const pending = (page: Page) => page.getByRole("button", { name: /待协调\s*1/ });

test("出游日期单选可改，未投计入待协调，结束后显示并列结果", async ({ page: owner, browser }) => {
  await login(owner, "poll-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  await owner.getByRole("link", { name: "家庭概览" }).click();
  await button(owner, "待协调").click();
  await button(owner, "发起投票").click();
  await owner.getByLabel("投票标题").fill("哪天去湖边露营？");
  await owner.getByLabel("候选日期 1").fill("2027-04-03");
  await owner.getByLabel("候选日期 2").fill("2027-04-03");
  await expect(button(owner, "发布投票")).toBeDisabled();
  await owner.getByLabel("候选日期 2").fill("2027-04-04");
  await button(owner, "发布投票").click();
  await expect(button(owner, "发起投票")).toBeFocused();
  await expect(pending(owner)).toBeVisible();
  await owner.getByRole("radio", { name: /2027-04-03/ }).check();
  await button(owner, "投票").click();
  await expect(button(owner, "待协调")).toBeVisible();
  const guest = await browser.newPage({ locale: "zh-CN" });

  try {
    await login(guest, "poll-member@example.test");
    await joinHome(guest, code);
    await pending(guest).click();
    await expect(button(guest, "结束投票")).toHaveCount(0);
    await expect(guest.getByText("我的选择")).toHaveCount(0);
    await guest.getByRole("radio", { name: /2027-04-03/ }).check();
    await button(guest, "投票").click();
    await expect(guest.getByText("2 票", { exact: true })).toBeVisible();
    await guest.getByRole("radio", { name: /2027-04-04/ }).check();
    // 改投已落库，等小满先读到结束结果后再交付旧响应。
    const saved = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();

    await guest.route("**/polls/*", async (route) => {
      const response = await route.fetch({ url: process.env.STACK_API + new URL(route.request().url()).pathname });
      saved.resolve();
      await release.promise;
      await route.fulfill({ response });
    });

    // 读取先发起，服务端在结束后才处理，验证返回顺序和发起顺序不一致。
    const read = Promise.withResolvers<void>();
    const closed = Promise.withResolvers<void>();

    await guest.route("**/polls", async (route) => {
      read.resolve();
      await closed.promise;
      await route.fallback();
    }, { times: 1 });

    await focusDesk(guest);
    await read.promise;
    await button(guest, "改投").click();
    await saved.promise;
    await focusDesk(owner);
    await expect(owner.getByText("1 票", { exact: true })).toHaveCount(2);
    await button(owner, "结束投票").click();
    await button(owner, "确认结束").click();
    await expect(owner.getByText("并列最高")).toHaveCount(2);
    closed.resolve();
    await expect(guest.getByText("已结束", { exact: true })).toBeVisible();
    release.resolve();
    await expect(button(guest, "发起投票")).toBeEnabled();
    await expect(guest.getByText("1 票", { exact: true })).toHaveCount(2);
    await expect(guest.getByRole("radio", { name: /2027-04-04/ })).toBeDisabled();
    await expect(button(guest, "转为安排")).toHaveCount(0);
    await button(owner, "转为安排").click();
    await expect(button(owner, "确认创建")).toBeDisabled();
    await owner.getByLabel("安排日期", { exact: true }).selectOption("2027-04-04");
    const preview = owner.getByRole("form", { name: "转为安排" });
    const assignee = preview.getByLabel("负责人", { exact: true });
    await assignee.selectOption({ label: "小满" });
    await owner.route("**/polls/*/task", (route) => route.fulfill({ status: 404 }), { times: 2 });
    await owner.route("**/polls", (route) => route.fulfill({ status: 503 }), { times: 1 });
    await button(owner, "确认创建").click();
    await expect(owner.getByText("投票未能同步")).toBeVisible();
    await button(owner, "确认创建").click();
    await expect(owner.getByText("负责人已失效，请重新选择。")).toBeVisible();
    await expect(preview.getByLabel("安排日期")).toHaveValue("2027-04-04");
    await assignee.selectOption("");
    await button(owner, "确认创建").click();
    await expect(owner.getByText("已转为安排", { exact: true })).toBeVisible();
    await focusDesk(guest);
    await expect(guest.getByText("已转为安排", { exact: true })).toBeVisible();
    await switchLanguage(guest, "en");
    await expect(guest.getByText("Tied", { exact: true })).toHaveCount(2);
  } finally {
    await guest.close();
  }
});
