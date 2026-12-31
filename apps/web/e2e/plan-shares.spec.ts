import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => sessionStorage.setItem("dayweave.session", "a".repeat(43)));
  await page.route("http://localhost:3000/**", (route) =>
    route.continue({ url: route.request().url().replace("localhost:3000", "127.0.0.1:4300") }),
  );

  await page.route("**/api/auth/session", (route) =>
    route.fulfill({ json: { userId: randomUUID(), expiresAt: new Date(Date.now() + 3600000).toISOString() } }),
  );
});

test("无时间不能分享忙闲，同名区分且重入后清除原有选择", async ({ page }) => {
  const person = {
    familyId: randomUUID(), familyName: "春日 · 小屋", senderId: randomUUID(), senderName: "小雨",
    recipientId: randomUUID(), recipientName: "小满",
  };
  const second = {
    ...person, familyId: randomUUID(), familyName: "春日", senderId: randomUUID(),
    recipientId: randomUUID(), recipientName: "小屋 · 小满",
  };
  const plans = [{
    planId: randomUUID(), title: "理书架", date: null, time: null, completed: false,
    version: 1, trashedAt: null, grants: [],
  }];
  const received = [{ mode: "details", familyName: "春日 · 小屋", senderName: "小满", title: "练琴" }];
  let removed = false;

  await page.route("**/api/plan-shares", (route) =>
    route.fulfill({ json: { plans, people: removed ? [] : [person, second], received: removed ? [] : received } }),
  );

  await page.goto("/personal");
  await expect(page.getByText("练琴")).toBeVisible();
  await page.getByRole("button", { name: "分享计划：理书架" }).click();
  const dialog = page.getByRole("dialog");
  const recipient = dialog.getByRole("radio", { name: new RegExp(person.recipientId.slice(0, 8)) });
  await expect(dialog.getByText(/小满 #/)).toHaveCount(2);
  await recipient.check();
  await expect(dialog).toContainText("补全日期和时间");
  await expect(dialog.getByRole("button", { name: "确认分享" })).toBeDisabled();
  person.senderId = randomUUID();
  await page.clock.fastForward(30000);
  await expect(recipient).not.toBeChecked();
  await expect(dialog.getByRole("button", { name: "确认分享" })).toHaveCount(0);
  removed = true;
  await page.clock.fastForward(30000);
  await expect(dialog).toContainText("暂无可分享的家人");
  await expect(page.getByText("练琴")).toHaveCount(0);
  await expect(dialog.getByText(/小满/)).toHaveCount(0);
});

test("写入成功后读取失败保留本人结果，写后读取期间重新聚焦立即核对", async ({ page }) => {
  const row = {
    planId: randomUUID(), title: "看展", date: null, time: null, completed: false, version: 1, trashedAt: null,
  };
  const gate = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  let fail = false;
  let hold = false;

  await page.route("**/api/plan-shares", async (route) => {
    if (fail) {
      return route.abort();
    }

    if (hold) {
      hold = false;
      started.resolve();
      await gate.promise;
    }

    await route.fulfill({ json: { people: [], plans: [{ ...row, grants: [] }], received: [] } });
  });

  await page.route("**/api/personal-plans/*", (route) => {
    row.completed = !row.completed;
    row.version++;
    return route.fulfill({ json: row });
  });

  await page.goto("/personal");
  const checkbox = page.getByRole("checkbox", { name: row.title });
  await expect(checkbox).toBeEnabled();
  fail = true;
  await checkbox.click();
  await expect(page.getByRole("alert").filter({ hasText: "保存成功" })).toBeVisible();
  await expect(checkbox).toBeChecked();
  await expect(checkbox).toBeDisabled();
  await page.route("**/api/personal-plans", (route) => route.abort());
  await page.getByLabel("标题", { exact: true }).fill("另一笔");
  await page.getByRole("button", { name: "添加计划" }).click();
  await expect(page.getByText(/操作未确认/)).toBeVisible();
  await page.clock.fastForward(30000);
  await expect(page.getByText(/未能读取个人计划/)).toBeVisible();
  await expect(page.getByText(/保存成功/)).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "刷新列表" }).click();
  await expect(checkbox).toBeEnabled();
  hold = true;
  await checkbox.click();
  await started.promise;

  try {
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await expect(page.getByText(/暂时无法核对分享/)).toBeVisible();

    await page.evaluate(() => {
      Reflect.deleteProperty(document, "hidden");
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await expect(page.getByText("还没有收到分享")).toBeVisible();
  } finally {
    gate.resolve();
  }

  await expect(checkbox).not.toBeChecked();
});
