import { expect, test, type Page, visit, network, selectPage } from "../fixtures/client";
import { button, createHome, invite, joinHome, login, stackApi } from "./family-helpers";


const shares = "**/api/plan-shares";

async function refocus(page: Page) {
  await selectPage(page);
  const read = network(page).waitForResponse((response) =>
    response.url().endsWith("/api/plan-shares") && response.request().method() === "GET",
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  expect((await read).status()).toBe(200);
}

test("个人分享只显示授权字段，原件改名随刷新同步，读取失败和撤销后不泄露", async ({ page: owner, newPage }) => {
  await login(owner, "share-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  const member = await newPage();
  const release = Promise.withResolvers<void>();

  try {
    await login(member, "share-member@example.test");
    await joinHome(member, code);
    await expect(button(member, "添加记事")).toBeEnabled();
    await visit(member, "/personal");
    const inbox = member.getByRole("region", { name: "分享给我" });
    await expect(member.getByText("还没有个人计划")).toBeVisible();
    await expect(inbox).toHaveCount(0);
    await selectPage(owner);
    await visit(owner, "/personal");
    const title = "准备钢琴独奏";
    await button(owner, "全部安排").click();
    await owner.getByLabel("标题", { exact: true }).fill(title);
    await owner.getByLabel("安排日期").fill("2028-02-29");
    await owner.getByLabel("安排时间").fill("17:30");
    await button(owner, "添加计划").click();
    const dialog = owner.getByRole("dialog");
    const recipient = dialog.getByRole("radio", { name: /小满/ });
    const preview = dialog.getByRole("region", { name: "对方看到的内容" });
    await button(owner, "更多：" + title).click();
    await button(owner, "分享计划：" + title).click();
    await expect(recipient).not.toBeChecked();
    await recipient.check();
    await expect(dialog.getByRole("radio", { name: /仅显示忙碌/ })).toBeChecked();
    await expect(preview).toContainText("17:30");
    await expect(preview).not.toContainText(title);
    expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    await button(owner, "确认分享").click();
    await expect(dialog).toBeHidden();
    await refocus(member);
    await expect(inbox).toContainText("忙碌");
    await expect(inbox).toContainText("17:30");
    await expect(inbox).toContainText("小雨");
    await expect(inbox).not.toContainText(title);
    expect(await member.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    await selectPage(owner);
    await button(owner, "分享计划：" + title).click();
    await recipient.check();
    await dialog.getByRole("radio", { name: /选择可见内容/ }).check();
    await expect(button(owner, "更新分享")).toBeDisabled();
    await dialog.getByRole("checkbox", { name: "标题" }).check();
    await expect(dialog.getByRole("checkbox", { name: "日期和时间" })).not.toBeChecked();
    await expect(dialog.getByRole("checkbox", { name: "完成状态" })).not.toBeChecked();
    await expect(preview).toContainText(title);
    await expect(preview).not.toContainText("17:30");
    await button(owner, "更新分享").click();
    await expect(dialog).toBeHidden();
    await selectPage(member);
    await button(member, "刷新列表").click();
    await expect(inbox).toContainText(title);
    await expect(inbox).not.toContainText(/17:30|2028-02-29|已完成|未完成/);
    const renamed = "准备钢琴合奏";
    await selectPage(owner);
    await button(owner, "编辑计划：" + title).click();
    await expect(dialog.getByRole("complementary")).toContainText("春日小屋 · 小满 — 标题");
    await dialog.getByLabel("标题", { exact: true }).fill(renamed);
    await button(owner, "保存修改").click();
    await expect(dialog).toBeHidden();
    await refocus(member);
    await expect(inbox).toContainText(renamed);
    await expect(inbox).not.toContainText(title);

    // 先保留真实旧响应，等更新的一次刷新失败后再返回，不能恢复已隐藏的内容。
    const held = Promise.withResolvers<void>();

    await network(member).route(shares, async (route) => {
      const response = await route.fetch({ url: stackApi() + "/api/plan-shares" });
      expect(await response.text()).toContain(renamed);
      held.resolve();
      await release.promise;
      await route.fulfill({ response });
    }, { times: 1 });

    await button(member, "刷新列表").click();
    await held.promise;
    await network(member).route(shares, (route) => route.abort(), { times: 1 });
    await member.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(inbox).toContainText("暂时无法核对分享");
    await expect(inbox).not.toContainText(renamed);
    const late = network(member).waitForResponse(shares);
    release.resolve();
    await (await late).finished();

    await member.evaluate(() => new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    }));

    await expect(inbox).toContainText("暂时无法核对分享");
    await expect(inbox).not.toContainText(renamed);
    await refocus(member);
    await expect(inbox).toContainText(renamed);
    await selectPage(owner);
    await button(owner, "分享计划：" + renamed).click();
    await recipient.check();
    await button(owner, "撤销分享").click();
    await expect(dialog).toBeHidden();
    await refocus(member);
    await expect(inbox).toHaveCount(0);
    await expect(member.getByText(renamed)).toHaveCount(0);
  } finally {
    release.resolve();
    await member.close();
  }
});
