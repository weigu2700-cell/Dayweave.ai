import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const api = "http://127.0.0.1:4000/api";
const token = "a".repeat(43);
const expiresAt = new Date(Date.now() + 3600_000).toISOString();
const families = ["春日小屋", "夏日小屋"].map((name) => ({
  familyId: randomUUID(), memberId: randomUUID(), name, displayName: "小雨", role: "owner",
}));
const [first, second] = families;
const familyPath = `/families/${second.familyId}`;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }) => {
  // 保留联调要求的浏览器来源，同时避开开发中的 3000 端口。
  await page.route("**/*", (route) => route.abort());
  await page.route("http://localhost:3000/**", (route) =>
    route.continue({ url: route.request().url().replace("localhost:3000", "127.0.0.1:4300") }),
  );

  await page.route(`${api}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice(4);

    if (path === "/auth/email/login") {
      const next = request.postDataJSON().email === "new@example.test" ? "b".repeat(43) : token;
      return route.fulfill({ json: { token: next, expiresAt } });
    }

    if (!request.headers().authorization) {
      return route.fulfill({ status: 401 });
    }

    if (path === "/auth/session") {
      return route.fulfill({ json: { userId: randomUUID(), expiresAt } });
    }

    if (path === "/families") {
      return route.fulfill({ json: families });
    }

    const current = families.find((family) => path === `/families/${family.familyId}`);

    if (current) {
      return route.fulfill({ json: current });
    }

    if (path === familyPath + "/invitations") {
      return route.fulfill({
        status: 201,
        json: {
          invitationId: randomUUID(), token: "i".repeat(43),
          createdAt: new Date().toISOString(), expiresAt,
        },
      });
    }

    return route.fulfill({ status: 404 });
  });
});

async function login(page: Page, email = "one@example.test") {
  await expect(page).toHaveURL("/login");
  await page.getByLabel("测试邮箱").fill(email);
  await page.getByLabel("邮箱验证码").fill("123456");
  await button(page, "登录").click();
  await expect(page).toHaveURL("/families");
  await expect(page.getByRole("heading", { name: first.name })).toBeVisible();
}

async function showCode(page: Page) {
  await page.getByRole("link", { name: "邀请管理" }).click();
  await button(page, "创建邀请").click();
  await expect(page.locator("code")).toBeVisible();
}

test("直达受保护地址、恢复、切换和后退都不会带回旧邀请码", async ({ page }) => {
  await page.goto(familyPath + "/members");
  await login(page);
  await page.getByRole("link", { name: new RegExp(second.name) }).click();
  await expect(page).toHaveURL(familyPath);
  await page.reload();
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  await showCode(page);
  await page.getByRole("link", { name: new RegExp(first.name) }).click();
  await expect(page.getByRole("heading", { name: first.name })).toBeVisible();
  await expect(page.locator("code")).toHaveCount(0);
  await page.goBack();
  await expect(button(page, "创建邀请")).toBeVisible();
  await expect(page.locator("code")).toHaveCount(0);
});

test("上个页面迟到的 401 仍会清除同一会话和邀请码", async ({ page }) => {
  await page.goto("/families");
  await login(page);
  await page.getByRole("link", { name: new RegExp(second.name) }).click();
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  const reply = Promise.withResolvers<void>();
  const members = api + familyPath + "/members";

  await page.route(members, async (route) => {
    await reply.promise;
    await route.fulfill({ status: 401 });
  });

  const loading = page.waitForRequest(members);
  await page.getByRole("link", { name: "家庭成员" }).click();
  await loading;
  await page.goBack();
  await showCode(page);
  reply.resolve();
  await expect(page).toHaveURL("/login");
  await expect(page.locator("code")).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("dayweave.session"))).toBeNull();
});

test("跨页读取失败也要告知创建已成功", async ({ page }) => {
  await page.goto("/families");
  await login(page);

  await page.route(api + "/families", (route) => {
    if (route.request().method() === "GET") {
      return route.abort();
    }

    return route.fulfill({
      status: 201, json: { familyId: second.familyId, memberId: second.memberId },
    });
  });

  await page.getByText("创建新家庭").click();
  await page.getByLabel("家庭名称").fill(second.name);
  await page.getByLabel("我的称呼").fill("小雨");
  await button(page, "创建家庭").click();
  await expect(page).toHaveURL(familyPath);
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("家庭已创建，但未能加载最新数据");
});

test("旧账号的退出响应不能清空新会话或提前解除退出按钮禁用", async ({ page }) => {
  await page.goto("/families");
  await login(page);
  const firstExit = Promise.withResolvers<void>();
  const secondExit = Promise.withResolvers<void>();
  const session = api + "/auth/session";

  await page.route(session, async (route) => {
    const old = route.request().headers().authorization === "Bearer " + token;
    await (old ? firstExit : secondExit).promise;
    await route.fulfill({ status: old ? 204 : 503 });
  });

  const logout = button(page, "退出登录");
  const pending = page.waitForRequest(session);
  await logout.click();
  await pending;
  await page.route(api + "/families", (route) => route.fulfill({ status: 401 }), { times: 1 });
  await button(page, "刷新列表").click();
  await login(page, "new@example.test");
  const nextRequest = page.waitForRequest(session);
  await logout.click();
  await nextRequest;
  const delivered = page.waitForResponse(session);
  firstExit.resolve();
  await (await delivered).finished();
  await expect(logout).toBeDisabled();
  secondExit.resolve();
  await expect(page.getByText(/未能退出/)).toBeVisible();
  await expect(logout).toBeEnabled();
  await expect(page).toHaveURL("/families");
  expect(await page.evaluate(() => sessionStorage.getItem("dayweave.session"))).toBe("b".repeat(43));
});

test("窄屏登录可以发码、更换邮箱，并在验证失败后重试", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });

  await page.route(api + "/auth/email/code", (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ email: "one@example.test" });
    return route.fulfill({ status: 204 });
  });

  await page.goto("/login");
  const email = page.getByLabel("测试邮箱");
  const code = page.getByLabel("邮箱验证码");
  await email.fill("one@example.test");
  await button(page, "获取验证码").click();
  await expect(page.getByRole("status")).toContainText("5 分钟");
  await expect(page.getByRole("button", { name: /后重发/ })).toBeDisabled();
  await code.fill("123456");
  await email.fill("two@example.test");
  await expect(code).toHaveValue("");
  await expect(button(page, "获取验证码")).toBeEnabled();
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.route(api + "/auth/email/login", (route) => route.fulfill({ status: 401 }), { times: 1 });
  await code.fill("000000");
  await button(page, "登录").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("验证码无效");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await login(page, "two@example.test");
});

test("窄屏下同名家庭可按编号区分，普通成员看不到邀请入口", async ({ page }) => {
  const namesakes = families.map((item) => ({ ...item, name: first.name, role: "member" }));
  await page.setViewportSize({ width: 320, height: 720 });
  await page.route(api + "/families", (route) => route.fulfill({ json: namesakes }));

  for (const family of namesakes) {
    await page.route(api + "/families/" + family.familyId, (route) => route.fulfill({ json: family }));
  }

  await page.goto("/families");
  await login(page);
  await expect(page.getByRole("link", { name: "家庭概览" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "邀请管理" })).toHaveCount(0);
  const selected = page.getByRole("link", { name: new RegExp(second.familyId.slice(0, 8)) });
  await selected.click();
  await expect(page).toHaveURL(familyPath);
  await expect(selected).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(second.familyId.slice(0, 8));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("所有者移除无账号成员时可取消，确认后仅删除选中的成员", async ({ page }) => {
  await page.goto("/families");
  await login(page);
  const url = `${api}/families/${first.familyId}/members`;
  const owner = {
    memberId: first.memberId, displayName: first.displayName, role: "owner", hasAccount: true,
  };
  const guest = { memberId: randomUUID(), displayName: "小满", role: "member", hasAccount: false };
  const writes: string[] = [];

  await page.route(`${api}/**`, (route) => {
    const request = route.request();

    if (request.method() !== "GET") {
      writes.push(`${request.method()} ${request.url()}`);
      expect(request.postData()).toBeNull();
      return route.fulfill({ status: 204 });
    }

    if (request.url() === url) {
      return route.fulfill({ json: writes.length ? [owner] : [owner, guest] });
    }

    return route.fallback();
  });

  await page.getByRole("link", { name: "家庭成员" }).click();
  const trigger = button(page, "移除");
  const dialog = page.getByRole("alertdialog");
  await trigger.click();
  await expect(dialog).toContainText(guest.displayName);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await dialog.getByRole("button", { name: "取消" }).click();
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);

  await trigger.click();
  await dialog.getByRole("button", { name: "确认移除" }).click();
  await expect(dialog).toBeHidden();
  await expect(button(page, "改称呼")).toHaveCount(1);
  await expect(trigger).toHaveCount(0);
  expect(writes).toEqual([`DELETE ${url}/${guest.memberId}`]);
});

test("普通成员退出只针对本人本次加入的记录", async ({ page }) => {
  const current = { ...first, role: "member" };
  const family = `${api}/families/${first.familyId}`;
  const me = {
    memberId: current.memberId, displayName: current.displayName, role: "member", hasAccount: true,
  };

  await page.route(family, (route) => route.fulfill({ json: current }));
  await page.route(family + "/members", (route) => route.fulfill({ json: [me] }));
  await page.goto("/families");
  await login(page);
  await page.getByRole("link", { name: "家庭成员" }).click();
  const leave = family + "/members/" + current.memberId + "/leave";
  const writes: string[] = [];

  await page.route(leave, (route) => {
    const request = route.request();
    writes.push(request.method());
    expect(request.postData()).toBeNull();
    return route.fulfill({ status: 204 });
  });

  await page.route(api + "/families", (route) => route.fulfill({ json: writes.length ? [second] : families }));
  await button(page, "退出家庭").click();
  await expect(button(page, "取消")).toBeFocused();
  expect(writes).toEqual([]);
  await button(page, "确认退出").click();
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  expect(writes).toEqual(["POST"]);
});

test("手机上可添加无账号成员、取消改名并保存新称呼", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/families");
  await login(page);
  const url = `${api}/families/${first.familyId}/members`;
  const memberId = randomUUID();
  const guest = { memberId, displayName: "", role: "member", hasAccount: false };

  await page.route(url, (route) => {
    const request = route.request();

    if (request.method() === "GET") {
      return route.fulfill({ json: guest.displayName ? [guest] : [] });
    }

    expect(request.method()).toBe("POST");
    expect(request.postDataJSON()).toEqual({ displayName: "小雨" });
    guest.displayName = "小雨";
    return route.fulfill({ status: 201, json: guest });
  });

  await page.route(url + "/" + memberId, (route) => {
    expect(route.request().method()).toBe("PATCH");
    expect(route.request().postDataJSON()).toEqual({ displayName: "雨点" });
    guest.displayName = "雨点";
    return route.fulfill({ json: guest });
  });

  await page.getByRole("link", { name: "家庭成员" }).click();
  await button(page, "添加成员").click();
  const input = page.getByPlaceholder("家庭称呼", { exact: true });
  await expect(input).toBeFocused();
  await input.fill("小雨");
  await button(page, "添加成员").click();
  await button(page, "改称呼").click();
  await input.fill("未保存");
  await button(page, "取消").click();
  await button(page, "改称呼").click();
  await expect(input).toHaveValue("小雨");
  await input.fill("雨点");
  await button(page, "保存").click();
  await expect(page.getByText("雨点", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("撤销邀请时可取消，确认后仅删除对应邀请", async ({ page }) => {
  await page.goto("/families");
  await login(page);
  const url = `${api}/families/${first.familyId}/invitations`;
  const invitation = { invitationId: randomUUID(), createdAt: new Date().toISOString(), expiresAt };
  const writes: string[] = [];

  await page.route(`${api}/**`, (route) => {
    const request = route.request();

    if (request.method() !== "GET") {
      writes.push(`${request.method()} ${request.url()}`);
      expect(request.postData()).toBeNull();
      return route.fulfill({ status: 204 });
    }

    if (request.url() === url) {
      return route.fulfill({ json: [invitation] });
    }

    return route.fallback();
  });

  await page.getByRole("link", { name: "邀请管理" }).click();
  await button(page, "查看有效邀请").click();
  const trigger = button(page, "撤销邀请");
  const dialog = page.getByRole("alertdialog");
  await trigger.click();
  await expect(dialog).toContainText(invitation.invitationId.slice(0, 8));
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  await dialog.getByRole("button", { name: "取消" }).click();
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);

  await trigger.click();
  await dialog.getByRole("button", { name: "确认撤销" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("暂无有效邀请")).toBeVisible();
  await expect(trigger).toHaveCount(0);
  expect(writes).toEqual([`DELETE ${url}/${invitation.invitationId}`]);
});

test("关闭后立即清除邀请码，刷新摘要不会带回明文", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/families");
  await login(page);
  await page.getByRole("link", { name: new RegExp(second.name) }).click();
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  await showCode(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await button(page, "关闭").click();
  await expect(page.locator("code")).toHaveCount(0);
  const url = api + familyPath + "/invitations";
  const item = { invitationId: randomUUID(), createdAt: new Date().toISOString(), expiresAt };
  await page.route(url, (route) => route.fulfill({ json: [item] }));
  await button(page, "查看有效邀请").click();
  await expect(button(page, "撤销邀请")).toBeVisible();
  await page.route(url, (route) => route.fulfill({ json: [] }));
  await button(page, "刷新邀请").click();
  await expect(page.getByText("暂无有效邀请")).toBeVisible();
  await expect(page.locator("code")).toHaveCount(0);
  await expect(page.getByRole("main")).not.toContainText("i".repeat(43));
});

test("收起加入表单会清空邀请码和称呼，重新填写后可以加入", async ({ page }) => {
  const joined = { ...second, role: "member" };
  let accepted = 0;

  await page.route(api + "/families", (route) =>
    route.fulfill({ json: accepted ? [first, joined] : [first] }),
  );
  await page.route(api + familyPath, (route) =>
    accepted ? route.fulfill({ json: joined }) : route.fulfill({ status: 404 }),
  );
  await page.goto("/families");
  await login(page);
  await expect(page.getByRole("link", { name: new RegExp(second.name) })).toHaveCount(0);
  const summary = page.getByText("加入家庭", { exact: true });
  const code = page.getByLabel("邀请码", { exact: true });
  const name = page.getByLabel("加入后的称呼");
  const token = "b".repeat(43);
  await summary.click();
  await code.fill(token);
  await name.fill("旧称呼");
  await summary.click();
  await expect(code).toHaveValue("");
  await summary.click();
  await expect(name).toHaveValue("");
  await code.fill(token);
  await name.fill("小雨");

  await page.route(api + "/family-invitations/accept", (route) => {
    accepted++;
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ displayName: "小雨", token });
    return route.fulfill({ status: 201, json: { familyId: second.familyId, memberId: second.memberId } });
  });

  await button(page, "确认加入").click();
  await expect(page).toHaveURL(familyPath);
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  expect(accepted).toBe(1);
  await expect(page.getByRole("link", { name: "邀请管理" })).toHaveCount(0);
  await expect(code).toHaveValue("");
});
