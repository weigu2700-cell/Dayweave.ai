import { webOrigin } from "../fixtures/web-origin";
import { randomUUID } from "node:crypto";
import { expect, test, visit, address, network } from "../fixtures/client";
import { mockProfile, switchLanguage } from "../fixtures/profile";

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await network(page).route("**/api/personal-goals", (route) => route.fulfill({ json: [] }));
  await page.addInitScript(() => sessionStorage.setItem("dayweave.session", "a".repeat(43)));
  await network(page).route("http://localhost:3000/**", (route) =>
    route.continue({ url: route.request().url().replace("http://localhost:3000", webOrigin()) }),
  );

  await network(page).route("**/api/auth/session", (route) =>
    route.fulfill({ json: { userId: randomUUID(), expiresAt: new Date(Date.now() + 3600000).toISOString() } }),
  );
  await mockProfile(page);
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

  await network(page).route("**/api/plan-shares", (route) =>
    route.fulfill({ json: { plans, people: removed ? [] : [person, second], received: removed ? [] : received } }),
  );

  await visit(page, "/personal");
  await expect(page.getByText("练琴")).toBeVisible();
  await page.getByRole("button", { name: "全部安排" }).click();
  await page.getByRole("button", { name: "更多：理书架" }).click();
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
  let reads = 0;

  await network(page).route("**/api/plan-shares", async (route) => {
    reads++;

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

  await network(page).route("**/api/personal-plans/*", (route) => {
    row.completed = !row.completed;
    row.version++;
    return route.fulfill({ json: row });
  });

  await visit(page, "/personal");
  await page.getByRole("button", { name: "全部安排" }).click();
  const checkbox = page.getByRole("checkbox", { name: row.title });
  await expect(checkbox).toBeEnabled();
  fail = true;
  await checkbox.click();
  await expect(page.getByRole("alert").filter({ hasText: "保存成功" })).toBeVisible();
  await page.getByRole("button", { name: /^已完成/ }).click();
  await expect(checkbox).toBeChecked();
  await expect(checkbox).toBeDisabled();
  await network(page).route("**/api/personal-plans", (route) => route.abort());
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
    const before = reads;
    await page.clock.fastForward(30_000);

    await page.evaluate(() => {
      Reflect.deleteProperty(document, "hidden");
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await expect(page.getByRole("region", { name: "分享给我" })).toHaveCount(0);
    // 隐藏期间不轮询，回到前台只补一次读取。
    expect(reads).toBe(before + 1);
  } finally {
    gate.resolve();
  }

  await page.getByRole("button", { name: /^全部未完成/ }).click();
  await expect(checkbox).not.toBeChecked();
});

test("窄屏只显示下载引导，桌面跨年选日与家庭弹窗保留个人草稿", async ({ page }) => {
  await network(page).route("**/api/families", (route) => route.fulfill({ json: [] }));
  await network(page).route("**/api/plan-shares", (route) => route.fulfill({ json: { plans: [], people: [], received: [] } }));
  await page.setViewportSize({ width: 320, height: 800 });
  await network(page).route("**/api/auth/session", (route) =>
    route.fulfill({ json: { userId: randomUUID(), expiresAt: new Date("2028-01-01T00:30:00").toISOString() } }));
  await page.clock.setSystemTime(new Date("2027-12-31T23:59:45"));
  await visit(page, "/families");
  await expect(page.getByRole("heading", { name: "下载 DayWeave App" })).toBeVisible();
  await expect(page.getByLabel("标题", { exact: true })).toHaveCount(0);
  await page.setViewportSize({ width: 1280, height: 800 });
  const family = page.getByRole("textbox", { name: "家庭名称" });
  const join = page.getByRole("button", { name: "加入家庭", exact: true });
  const code = page.getByRole("textbox", { name: "邀请码" });

  await expect(page).toHaveURL(address("/personal"));
  const title = page.getByLabel("标题", { exact: true });

  await expect(page.locator("[aria-current=date]")).toContainText("31");
  await page.getByRole("button", { name: "今天", exact: true }).click();
  await expect(page.getByLabel("安排日期")).toHaveValue("2027-12-31");
  await page.clock.fastForward(20000);
  await expect(page.getByLabel("安排日期")).toHaveValue("2028-01-01");
  await page.clock.setSystemTime(new Date("2027-12-31T23:59:45"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByLabel("安排日期")).toHaveValue("2027-12-31");
  await page.getByLabel("安排日期").fill("2028-05-12");
  await page.clock.fastForward(20000);
  await expect(page.locator("[aria-current=date]")).toContainText("1");
  await expect(page.getByLabel("安排日期")).toHaveValue("2028-05-12");
  await page.locator("[aria-current=date]").click();
  await page.getByLabel("安排日期").fill("");
  await page.locator("[aria-current=date]").click();
  await expect(page.getByLabel("安排日期")).toHaveValue("");
  await title.fill("散步");
  await page.setViewportSize({ width: 767, height: 800 });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "下载 DayWeave App" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  const dock = page.getByRole("navigation", { name: "常用工具" });

  await expect(dock.getByRole("button", { name: "家庭" })).toHaveCount(0);
  await page.locator("[data-sidebar]").getByRole("button", { name: "家庭", exact: true }).click();
  await family.fill("小屋");
  await join.click();
  expect(await code.evaluate((field) => document.activeElement === field)).toBe(true);
  await code.fill("private");
  await page.getByRole("button", { name: "创建新家庭" }).click();
  await expect(family).toBeFocused();
  await expect(family).toHaveValue("小屋");
  await join.click();
  await expect(code).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(title).toHaveValue("散步");
  await expect(page.getByRole("region", { name: "分享给我" })).toHaveCount(0);
});

test("逾期优先，七天筛选包含今天，缩窗按 Escape 不会丢失编辑草稿", async ({ page }) => {
  const plans = ["下周", "今天要做", "逾期事项", "周末"].map((title, i) => ({
    title, planId: randomUUID(), version: 1, grants: [], completed: false, trashedAt: null, time: null,
    date: ["2028-01-07", "2027-12-31", "2027-12-30", "2028-01-06"][i],
  }));

  await page.clock.setSystemTime(new Date("2027-12-31T12:00:00"));
  await network(page).route("**/api/auth/session", (route) =>
    route.fulfill({ json: { userId: randomUUID(), expiresAt: new Date("2027-12-31T12:30:00").toISOString() } }));
  await network(page).route("**/api/plan-shares", (route) => route.fulfill({ json: { plans, people: [], received: [] } }));
  await visit(page, "/personal");
  await page.getByRole("button", { name: "全部安排" }).click();
  await expect(page.getByRole("checkbox").first()).toHaveAccessibleName("逾期事项");
  await page.getByRole("button", { name: /未来 7 天/ }).click();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await page.getByRole("searchbox").fill("周");
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await expect(page.getByRole("checkbox", { name: "周末" })).toBeVisible();
  await page.getByRole("searchbox").press("Escape");
  await page.getByRole("button", { name: "编辑计划：今天要做" }).click();
  const draft = page.getByRole("dialog").getByLabel("标题", { exact: true });
  await draft.fill("保留草稿");
  await page.setViewportSize({ width: 767, height: 800 });
  await expect(page.getByRole("heading", { name: "下载 DayWeave App" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(draft).toHaveValue("保留草稿");
});

test("今天分开定时、当天、逾期和完成，切换保留草稿，分享改期先核对", async ({ page }) => {
  const today = "2027-12-31";
  const person = {
    familyId: randomUUID(), familyName: "小屋", senderId: randomUUID(), senderName: "小雨",
    recipientId: randomUUID(), recipientName: "小满",
  };
  const plans = ["逾期", "定时", "无钟点", "做完", "明日计划"].map((title, i) => ({
    title, planId: randomUUID(), version: 1, completed: i === 3, trashedAt: null,
    date: i === 0 ? "2027-12-30" : i === 4 ? "2028-01-01" : today, time: i === 1 ? "18:00" : i === 4 ? "09:00" : null,
    grants: i === 1 ? [{ recipientId: person.recipientId, scope: { mode: "busy" } }] : [],
  }));
  await page.clock.setSystemTime(new Date(today + "T12:00:00"));
  await network(page).route("**/api/auth/session", (route) =>
    route.fulfill({ json: { userId: randomUUID(), expiresAt: "2028-01-02T00:00:00.000Z" } }));
  await network(page).route("**/api/plan-shares", (route) => route.fulfill({ json: { plans, people: [person], received: [] } }));
  await visit(page, "/personal");
  await expect(page.getByText("还剩 2 项")).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await expect(page.getByText("下一项")).toBeVisible();
  await expect(page.getByRole("button", { name: /明日计划/ })).toBeVisible();
  await page.locator("summary").filter({ hasText: "逾期" }).click();
  await expect(page.getByRole("checkbox", { name: "逾期" })).toBeVisible();
  await page.getByRole("button", { name: "改期：定时" }).click();
  await page.getByRole("button", { name: "改到明天" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("小屋 · 小满");
  await expect(dialog).toContainText("2027-12-31 18:00 → 2028-01-01 18:00");
  await dialog.getByLabel("安排日期").clear();
  await expect(dialog).toContainText("清空时间将停止分享忙碌时刻");
  await dialog.getByRole("button", { name: "取消" }).click();
  await page.getByLabel("标题", { exact: true }).fill("草稿");
  await page.getByRole("button", { name: "全部安排" }).click();
  await expect(page.getByLabel("安排日期")).toHaveValue(today);
  await page.getByRole("button", { name: /^今天/ }).first().click();
  await switchLanguage(page, "en");
  await page.clock.setSystemTime(new Date(today + "T23:59:58"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator("[data-plan-list]").getByText("Up next")).toHaveCount(0);
  await page.clock.setSystemTime(new Date("2028-01-01T00:00:01"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator("[data-plan-list]").getByText("Up next")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "明日计划" })).toBeVisible();
});
