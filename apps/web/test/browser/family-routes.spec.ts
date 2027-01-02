import { webOrigin } from "../fixtures/web-origin";
import { randomUUID } from "node:crypto";
import { expect, test, type Page, visit, address, network } from "../fixtures/client";
import { mockProfile, switchLanguage } from "../fixtures/profile";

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
  await network(page).route("**/*", (route) => route.abort());
  await network(page).route("http://localhost:3000/**", (route) =>
    route.continue({ url: route.request().url().replace("http://localhost:3000", webOrigin()) }),
  );

  await network(page).route(`${api}/**`, async (route) => {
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

    if (path.endsWith("/notifications")) {
      return route.fulfill({ json: { items: [], unreadCount: 0, nextCursor: null } });
    }

    if (path === "/personal-goals") {
      return route.fulfill({ json: [] });
    }

    if (path === "/families") {
      return route.fulfill({ json: families });
    }

    const current = families.find((family) => path === `/families/${family.familyId}`);

    if (current) {
      return route.fulfill({ json: current });
    }

    const home = families.find((item) => path === `/families/${item.familyId}/members`);

    if (home && request.method() === "GET") {
      const { memberId, displayName, role } = home;
      return route.fulfill({ json: [{ memberId, displayName, role, hasAccount: true }] });
    }

    if (request.method() === "GET" && path.endsWith("/note")) {
      return route.fulfill({ json: { text: "", version: 0, editorMemberId: null } });
    }

    if (request.method() === "GET" && (path.endsWith("/tasks") || path.endsWith("/polls"))) {
      return route.fulfill({ json: [] });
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

  await mockProfile(page);
});

async function login(page: Page, email = "one@example.test") {
  await expect(page).toHaveURL(address("/login"));
  await page.getByLabel("测试邮箱").fill(email);
  await page.getByLabel("邮箱验证码").fill("123456");
  await button(page, "登录").click();
  await expect(page).toHaveURL(address("/families"));
  await expect(page.getByRole("heading", { name: first.name })).toBeVisible();
}

async function showCode(page: Page) {
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: "邀请管理" }).click();
  await button(page, "创建邀请").click();
  await expect(page.locator("code")).toBeVisible();
}

test("直达受保护地址、恢复、切换和后退都不会带回旧邀请码", async ({ page }) => {
  await visit(page, familyPath + "/members");
  await login(page);
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: new RegExp(second.name) }).click();
  await expect(page).toHaveURL(address(familyPath));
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
  await visit(page, "/families");
  await login(page);
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: new RegExp(second.name) }).click();
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  const reply = Promise.withResolvers<void>();
  const members = api + familyPath + "/members";

  await network(page).route(members, async (route) => {
    await reply.promise;
    await route.fulfill({ status: 401 });
  }, { times: 1 });

  const loading = network(page).waitForRequest(members);
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: "家庭成员" }).click();
  await loading;
  await page.goBack();
  await showCode(page);
  reply.resolve();
  await expect(page).toHaveURL(address("/login"));
  await expect(page.locator("code")).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("dayweave.session"))).toBeNull();
});

test("离开家庭桌面后投票读取返回 401，清除同一会话", async ({ page }) => {
  await visit(page, "/families");
  await login(page);
  const url = api + familyPath + "/polls";
  const reply = Promise.withResolvers<void>();

  await network(page).route(url, async (route) => {
    await reply.promise;
    await route.fulfill({ status: 401 });
  }, { times: 1 });

  const loading = network(page).waitForRequest(url);
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: new RegExp(second.name) }).click();
  await loading;
  await showCode(page);
  reply.resolve();
  await expect(page).toHaveURL(address("/login"));
  await expect(page.locator("code")).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("dayweave.session"))).toBeNull();
});

test("跨页读取失败也要告知创建已成功", async ({ page }) => {
  await visit(page, "/families");
  await login(page);

  await network(page).route(api + "/families", (route) => {
    if (route.request().method() === "GET") {
      return route.abort();
    }

    return route.fulfill({
      status: 201, json: { familyId: second.familyId, memberId: second.memberId },
    });
  });

  await button(page, "切换家庭").click();
  await page.getByText("创建新家庭").click();
  await page.getByLabel("家庭名称").fill(second.name);
  await page.getByLabel("我的称呼").fill("小雨");
  await button(page, "创建家庭").click();
  await expect(page).toHaveURL(address(familyPath));
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("家庭已创建，但未能加载最新数据");
});

test("旧账号的退出响应不能清空新会话或提前解除退出按钮禁用", async ({ page }) => {
  await visit(page, "/families");
  await login(page);
  const firstExit = Promise.withResolvers<void>();
  const secondExit = Promise.withResolvers<void>();
  const session = api + "/auth/session";

  await network(page).route(session, async (route) => {
    const old = route.request().headers().authorization === "Bearer " + token;
    await (old ? firstExit : secondExit).promise;
    await route.fulfill({ status: old ? 204 : 503 });
  });

  const logout = button(page, "退出登录");
  const pending = network(page).waitForRequest(session);
  await logout.click();
  await pending;
  await network(page).route(api + "/families", (route) => route.fulfill({ status: 401 }), { times: 1 });
  await button(page, "切换家庭").click();
  await button(page, "刷新列表").click();
  await login(page, "new@example.test");
  const nextRequest = network(page).waitForRequest(session);
  await logout.click();
  await nextRequest;
  const delivered = network(page).waitForResponse(session);
  firstExit.resolve();
  await (await delivered).finished();
  await expect(logout).toBeDisabled();
  secondExit.resolve();
  await expect(page.getByText(/未能退出/)).toBeVisible();
  await expect(logout).toBeEnabled();
  await expect(page).toHaveURL(address("/families"));
  expect(await page.evaluate(() => sessionStorage.getItem("dayweave.session"))).toBe("b".repeat(43));
});

test("发码和验证期间只在对应按钮显示进度，失败后可重试", async ({ page }) => {
  await visit(page, "/login");
  await page.getByLabel("测试邮箱").fill("one@example.test");

  await network(page).route(api + "/auth/email/code", async (route) => {
    await expect(button(page, "发送中…")).toBeDisabled();
    await expect(button(page, "登录")).toBeDisabled();
    await route.fulfill({ status: 204 });
  });

  await page.keyboard.press("Tab");
  await expect(button(page, "获取验证码")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText("5 分钟");
  await expect(page.getByLabel("邮箱验证码")).toBeFocused();
  await page.getByLabel("邮箱验证码").fill("123456");

  await network(page).route(api + "/auth/email/login", async (route) => {
    await expect(button(page, "登录中…")).toBeDisabled();
    await expect(page.getByLabel("测试邮箱")).toBeDisabled();
    await route.fulfill({ status: 401 });
  });

  await button(page, "登录").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("验证码无效");
  await expect(button(page, "登录")).toBeEnabled();
});

test("窄屏登录可以发码、更换邮箱，并在验证失败后重试", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 640 });

  await network(page).route(api + "/auth/email/code", (route) => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ email: "one@example.test" });
    return route.fulfill({ status: 204 });
  });

  await visit(page, "/login");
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
  await network(page).route(api + "/auth/email/login", (route) => route.fulfill({ status: 401 }), { times: 1 });
  await code.fill("000000");
  await button(page, "登录").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("验证码无效");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
  await login(page, "two@example.test");
});

test("窄屏下同名家庭可按编号区分，普通成员看不到邀请入口", async ({ page }) => {
  const namesakes = families.map((item) => ({ ...item, name: first.name, role: "member" }));
  await page.setViewportSize({ width: 768, height: 720 });
  await network(page).route(api + "/families", (route) => route.fulfill({ json: namesakes }));

  for (const family of namesakes) {
    await network(page).route(api + "/families/" + family.familyId, (route) => route.fulfill({ json: family }));
  }

  await visit(page, "/families");
  await login(page);
  await button(page, "切换家庭").click();
  await expect(page.getByRole("link", { name: "家庭概览" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "邀请管理" })).toHaveCount(0);
  const selected = page.getByRole("link", { name: new RegExp(second.familyId.slice(0, 8)) });
  await selected.click();
  await expect(page).toHaveURL(address(familyPath));
  await button(page, "切换家庭").click();
  await expect(selected).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(second.familyId.slice(0, 8));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
});

test("所有者移除无账号成员时可取消，确认后仅删除选中的成员", async ({ page }) => {
  await visit(page, "/families");
  await login(page);
  const url = `${api}/families/${first.familyId}/members`;
  const owner = {
    memberId: first.memberId, displayName: first.displayName, role: "owner", hasAccount: true,
  };
  const guest = { memberId: randomUUID(), displayName: "小满", role: "member", hasAccount: false };
  const writes: string[] = [];

  await network(page).route(`${api}/**`, (route) => {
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

  await button(page, "切换家庭").click();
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

  await network(page).route(family, (route) => route.fulfill({ json: current }));
  await network(page).route(family + "/members", (route) => route.fulfill({ json: [me] }));
  await visit(page, "/families");
  await login(page);
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: "家庭成员" }).click();
  const leave = family + "/members/" + current.memberId + "/leave";
  const writes: string[] = [];

  await network(page).route(leave, (route) => {
    const request = route.request();
    writes.push(request.method());
    expect(request.postData()).toBeNull();
    return route.fulfill({ status: 204 });
  });

  await network(page).route(api + "/families", (route) => route.fulfill({ json: writes.length ? [second] : families }));
  await button(page, "退出家庭").click();
  await expect(button(page, "取消")).toBeFocused();
  expect(writes).toEqual([]);
  await button(page, "确认退出").click();
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  expect(writes).toEqual(["POST"]);
});

test("桌面可添加无账号成员、取消改名并保存新称呼", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 720 });
  await visit(page, "/families");
  await login(page);
  const url = `${api}/families/${first.familyId}/members`;
  const memberId = randomUUID();
  const me = { memberId: first.memberId, displayName: first.displayName, role: first.role, hasAccount: true };
  const guest = { memberId, displayName: "", role: "member", hasAccount: false };

  await network(page).route(url, (route) => {
    const request = route.request();

    if (request.method() === "GET") {
      return route.fulfill({ json: guest.displayName ? [me, guest] : [me] });
    }

    expect(request.method()).toBe("POST");
    expect(request.postDataJSON()).toEqual({ displayName: "小雨" });
    guest.displayName = "小雨";
    return route.fulfill({ status: 201, json: guest });
  });

  await network(page).route(url + "/" + memberId, (route) => {
    expect(route.request().method()).toBe("PATCH");
    expect(route.request().postDataJSON()).toEqual({ displayName: "雨点" });
    guest.displayName = "雨点";
    return route.fulfill({ json: guest });
  });

  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: "家庭成员" }).click();
  await button(page, "添加成员").click();
  const input = page.getByPlaceholder("家庭称呼", { exact: true });
  await expect(input).toBeFocused();
  const guestRow = page.getByRole("listitem").filter({ hasText: "无账号成员" });
  await input.fill("小雨");
  await button(page, "添加成员").click();
  await guestRow.getByRole("button", { name: "改称呼" }).click();
  await input.fill("未保存");
  await button(page, "取消").click();
  await guestRow.getByRole("button", { name: "改称呼" }).click();
  await expect(input).toHaveValue("小雨");
  await input.fill("雨点");
  await button(page, "保存").click();
  await expect(page.getByText("雨点", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
});

test("路由渲染失败时隐藏异常详情，切换语言后可重试并保留登录", async ({ page }) => {
  const invitation = { invitationId: randomUUID(), createdAt: new Date().toISOString(), expiresAt };
  await network(page).route(`${api}/families/${first.familyId}/invitations`, (route) => route.fulfill({ json: [invitation] }));
  await visit(page, "/families");
  await login(page);
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: "邀请管理" }).click();

  // 只在当前测试页面模拟到期时间格式化失败，无需在应用中加入测试路由。
  await page.evaluate(() => {
    Date.prototype.toLocaleString = () => {
      throw new Error("private-invitation-detail");
    };
  });

  await button(page, "查看有效邀请").click();
  await expect(page.getByRole("heading", { name: "暂时无法显示此页面" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("private-invitation-detail");
  await page.getByRole("combobox", { name: "语言" }).selectOption("en");
  await button(page, "Reload").click();
  await expect(button(page, "View active invitations")).toBeVisible();
  await expect(page).toHaveURL(address(`/families/${first.familyId}/invitations`));
});

test("撤销邀请时可取消，确认后仅删除对应邀请", async ({ page }) => {
  await visit(page, "/families");
  await login(page);
  const url = `${api}/families/${first.familyId}/invitations`;
  const invitation = { invitationId: randomUUID(), createdAt: new Date().toISOString(), expiresAt };
  const writes: string[] = [];

  await network(page).route(`${api}/**`, (route) => {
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

  await button(page, "切换家庭").click();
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
  await page.setViewportSize({ width: 768, height: 720 });
  await visit(page, "/families");
  await login(page);
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: new RegExp(second.name) }).click();
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  await showCode(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
  await button(page, "关闭").click();
  await expect(page.locator("code")).toHaveCount(0);
  const url = api + familyPath + "/invitations";
  const item = { invitationId: randomUUID(), createdAt: new Date().toISOString(), expiresAt };
  await network(page).route(url, (route) => route.fulfill({ json: [item] }));
  await button(page, "查看有效邀请").click();
  await expect(button(page, "撤销邀请")).toBeVisible();
  await network(page).route(url, (route) => route.fulfill({ json: [] }));
  await button(page, "刷新邀请").click();
  await expect(page.getByText("暂无有效邀请")).toBeVisible();
  await expect(page.locator("code")).toHaveCount(0);
  await expect(page.getByRole("main")).not.toContainText("i".repeat(43));
});

test("收起加入表单会清空邀请码和称呼，重新填写后可以加入", async ({ page }) => {
  const joined = { ...second, role: "member" };
  let accepted = 0;

  await network(page).route(api + "/families", (route) =>
    route.fulfill({ json: accepted ? [first, joined] : [first] }),
  );
  await network(page).route(api + familyPath, (route) =>
    accepted ? route.fulfill({ json: joined }) : route.fulfill({ status: 404 }),
  );
  await visit(page, "/families");
  await login(page);
  await button(page, "切换家庭").click();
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

  await network(page).route(api + "/family-invitations/accept", (route) => {
    accepted++;
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ displayName: "小雨", token });
    return route.fulfill({ status: 201, json: { familyId: second.familyId, memberId: second.memberId } });
  });

  await button(page, "确认加入").click();
  await expect(page).toHaveURL(address(familyPath));
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  expect(accepted).toBe(1);
  await button(page, "切换家庭").click();
  await expect(page.getByRole("link", { name: "邀请管理" })).toHaveCount(0);
  await expect(code).toHaveValue("");
});

test("分类入口聚焦时立即输入，标题和所选分类都保留", async ({ page }) => {
  await visit(page, "/families");
  await login(page);
  await expect(button(page, "添加记事")).toBeEnabled();
  const title = page.getByLabel("记事标题");

  await title.evaluate((input) => {
    // 在聚焦当帧输入，复现分类更新还未渲染时收到的首个输入事件。
    input.addEventListener("focus", () => {
      Reflect.set(HTMLTextAreaElement.prototype, "value", "买燕麦", input);
      input.dispatchEvent(new InputEvent("input", { bubbles: true, data: "买燕麦" }));
    }, { once: true });
  });

  await button(page, "添加采购记事").click();
  await expect(title).toHaveValue("买燕麦");
  await expect(page.getByLabel("分类", { exact: true })).toHaveValue("采购");
});

test("分类添加、勾选、取消完成与切换家庭", async ({ page }) => {
  const url = api + "/families/" + first.familyId + "/tasks";
  const draft = { title: "买燕麦", category: "采购", date: null };
  const task = { ...draft, taskId: randomUUID(), version: 1, completed: false };
  let loads = 0;
  const reply = Promise.withResolvers<void>();

  await network(page).route(url, async (route) => {
    if (route.request().method() === "GET") {
      loads++;
      return route.fulfill({ json: [] });
    }

    expect(route.request().postDataJSON()).toEqual({ ...draft, submissionId: expect.stringMatching(/^[a-f0-9-]{36}$/) });
    await reply.promise;
    return route.fulfill({ status: 201, json: task });
  });

  await network(page).route(url + "/" + task.taskId, (route) =>
    route.fulfill({ json: { ...task, ...route.request().postDataJSON() } }),
  );
  await visit(page, "/families");
  await login(page);
  await button(page, "添加采购记事").click();
  await expect(page.getByLabel("分类", { exact: true })).toHaveValue("采购");
  await page.getByLabel("安排日期").fill("");
  await page.getByLabel("记事标题").fill(draft.title);
  const saving = network(page).waitForRequest(url);
  await button(page, "添加记事").click();
  await saving;
  await button(page, "搜索").click();
  reply.resolve();
  await expect(page.getByLabel("记事标题")).toHaveValue("");
  await expect(page.getByLabel("搜索安排")).toBeVisible();
  const checkbox = page.getByRole("checkbox", { name: draft.title });
  await page.getByText(draft.title, { exact: true }).click();
  await expect(checkbox).toBeChecked();
  await checkbox.click();
  await expect(checkbox).not.toBeChecked();
  expect(loads).toBe(1);
  await page.getByLabel("记事标题").fill("仅留在上个家庭");
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: new RegExp(second.name) }).click();
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  await expect(checkbox).toHaveCount(0);
  await expect(page.getByLabel("记事标题")).toHaveValue("");
});

test("键盘切换生活空间，可收起卡片再切回今天", async ({ page }) => {
  await visit(page, "/families");
  await login(page);
  await page.setViewportSize({ width: 1440, height: 840 });
  await button(page, "切换侧栏").click();
  await button(page, "按空间").press("Enter");
  const menu = page.getByRole("menu", { name: "生活空间" });
  await menu.getByRole("menuitem", { name: "家庭采购" }).press("Enter");
  await expect(button(page, "按空间")).toBeFocused();
  await expect(page.getByRole("heading", { name: "今天", exact: true })).toHaveCount(0);
  await button(page, "收起家庭采购").click();
  await expect(button(page, "展开家庭采购")).toHaveAttribute("aria-expanded", "false");
  await button(page, "回到今天").click();
  await expect(page.getByRole("heading", { name: "今天" })).toBeVisible();
});

test("按分类筛选仍提示其他分类的同刻安排，切换语言后完成即可解除", async ({ page }) => {
  const url = api + "/families/" + first.familyId + "/tasks";
  const slot = { date: "2027-01-12", time: "16:30", assigneeId: first.memberId, version: 1, completed: false };
  const shopping = { ...slot, taskId: randomUUID(), category: "采购", title: "取生日蛋糕" };
  const pickup = { ...slot, taskId: randomUUID(), category: "孩子", title: "接小星放学" };
  const done = { ...slot, taskId: randomUUID(), category: "家务", title: "给花浇水", completed: true };
  await network(page).route(url, (route) => route.fulfill({ json: [shopping, pickup, done] }));

  await network(page).route(url + "/" + shopping.taskId, (route) => {
    expect(route.request().postDataJSON()).toEqual({ completed: true });
    shopping.completed = true;
    return route.fulfill({ json: shopping });
  });

  await visit(page, "/families");
  await login(page);
  await button(page, "家庭采购 1").click();
  await expect(button(page, "编辑记事：接小星放学")).toHaveCount(0);
  await expect(page.getByText("同一时间另有 1 项", { exact: true })).toBeVisible();
  await button(page, "编辑记事：取生日蛋糕").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(pickup.title);
  await expect(dialog).not.toContainText(done.title);
  const time = dialog.getByLabel("安排时间");
  await time.fill("16:31");
  await expect(dialog).not.toContainText(pickup.title);
  await time.fill("16:30");
  await expect(dialog).toContainText(pickup.title);
  await page.keyboard.press("Escape");
  await switchLanguage(page, "en");
  const warning = page.getByText("1 other task at this time", { exact: true });
  await expect(warning).toBeVisible();
  const checkbox = page.getByRole("checkbox", { name: shopping.title });
  await checkbox.click();
  await expect(checkbox).toBeChecked();
  await expect(warning).toHaveCount(0);
  await button(page, "All tasks").click();
  await expect(button(page, "Edit task: 接小星放学")).toBeVisible();
  await expect(warning).toHaveCount(0);
});

test("改期冲突保留编辑内容，转交也必须使用原版本", async ({ page }) => {
  const url = api + "/families/" + first.familyId + "/tasks";
  const task = { title: "买燕麦", taskId: randomUUID(), category: "采购", date: null, completed: false, version: 7 };
  const writes: unknown[] = [];
  const latest = { ...task, version: 8, assigneeId: randomUUID() };
  const member = { memberId: first.memberId, displayName: "待认领", role: "owner", hasAccount: true };
  await network(page).route(api + "/families/" + first.familyId + "/members", (route) => route.fulfill({ json: [member] }));
  await network(page).route(url, (route) => route.fulfill({ json: [writes.length ? latest : task] }));

  await network(page).route(url + "/**", (route) => {
    writes.push(route.request().postDataJSON());
    return route.fulfill({ status: 409 });
  });

  await visit(page, "/families");
  await login(page);
  await page.getByRole("button", { name: /^稍后安排/ }).click();
  await button(page, "编辑记事：买燕麦").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("安排日期").fill("2027-01-12");
  await dialog.getByLabel("安排时间").fill("16:30");
  await dialog.getByLabel("负责人", { exact: true }).selectOption(first.memberId);
  await expect(dialog.getByRole("region", { name: "变更预览" })).toContainText("家人「待认领」");
  expect(writes).toHaveLength(0);
  await button(page, "确认修改").click();
  await expect(dialog.getByRole("alert")).toContainText("记事已更新");
  await expect(dialog.getByLabel("安排日期")).toHaveValue("2027-01-12");
  await expect(dialog.getByLabel("安排时间")).toHaveValue("16:30");
  await expect(dialog.getByLabel("负责人", { exact: true })).toHaveValue(first.memberId);
  await button(page, "关闭").click();
  await expect(button(page, "编辑记事：买燕麦")).toContainText("待安排");
  await button(page, "编辑记事：买燕麦").click();
  await expect(dialog.getByLabel("负责人", { exact: true })).toHaveValue(latest.assigneeId);
  expect(writes).toEqual([{
    version: 7, date: "2027-01-12", time: "16:30", assigneeId: first.memberId,
    title: task.title, category: task.category, steps: [], removedSteps: [],
  }]);
});

test("调整指令只生成改期和转交预览，撤销建议保留手填内容", async ({ page }) => {
  const path = api + "/families/" + first.familyId;
  const task = { title: "买菜", taskId: randomUUID(), category: "采购", date: null, completed: false, version: 1 };
  const text = "改到明天下午四点，交给小雨";
  const url = path + "/task-drafts";
  const methods: string[] = [];
  network(page).on("request", (request) => methods.push(request.method()));
  await network(page).route(path + "/tasks", (route) => route.fulfill({ json: [task] }));
  await network(page).route(url, (route) => route.fulfill({ status: 201, json: { date: "2027-01-12", time: "16:00" } }));
  await visit(page, "/families");
  await login(page);
  await page.getByRole("button", { name: /^稍后安排/ }).click();
  await button(page, "编辑记事：买菜").click();
  const dialog = page.getByRole("dialog");
  const preview = dialog.getByRole("region", { name: "变更预览" });
  const instruction = dialog.getByLabel("调整指令");
  await dialog.getByLabel("记事标题").fill("买水果");
  await instruction.fill("选字中");
  await instruction.dispatchEvent("keydown", { key: "Enter", keyCode: 229 });
  await instruction.fill(text);
  const request = network(page).waitForRequest(url);
  await instruction.press("Enter");
  expect((await request).postDataJSON()).toEqual({ kind: "adjust", text, today: expect.any(String) });
  await expect(preview).toContainText("2027-01-12");
  await expect(preview).toContainText("16:00");
  await expect(preview).toContainText("小雨");
  await button(page, "撤销建议").click();
  await expect(dialog.getByLabel("记事标题")).toHaveValue("买水果");
  await expect(dialog.getByLabel("安排日期")).toHaveValue("");
  await expect(dialog.getByLabel("负责人", { exact: true })).toHaveValue("");
  await network(page).route(url, (route) => route.fulfill({ status: 201, json: { date: null, time: "15:30" } }));
  await dialog.getByLabel("安排日期").fill("2027-02-01");
  await instruction.fill("改到下午三点半");
  await button(page, "生成调整建议").click();
  await expect(preview).toContainText("15:30");
  await expect(preview).toContainText("2027-02-01");
  expect(methods).not.toContain("PATCH");
});

test("长清单滚动时可直接取消编辑，不改变原记事", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 600 });
  const methods: string[] = [];
  network(page).on("request", (request) => methods.push(request.method()));
  const steps = Array.from({ length: 20 }, (_, index) => ({ stepId: randomUUID(), title: "清单项" + index, done: false }));
  const task = { title: "采购", taskId: randomUUID(), category: "采购", date: null, completed: false, version: 1, steps };
  await network(page).route(api + "/families/" + first.familyId + "/tasks", (route) => route.fulfill({ json: [task] }));
  await visit(page, "/families");
  await login(page);
  await page.getByRole("button", { name: /^稍后安排/ }).click();
  const open = button(page, "编辑记事：采购");
  await open.click();
  const dialog = page.getByRole("dialog", { name: "记事详情" });
  const last = dialog.getByLabel("子项 20", { exact: true });
  await expect(button(page, "下移子项 20")).toBeDisabled();
  await last.fill("");
  await button(page, "确认修改").click();
  await expect(last).toBeFocused();
  await expect(last).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByRole("alert")).toContainText("子项 20");
  await last.fill("物品".repeat(50));
  await expect(button(page, "确认修改")).toBeInViewport({ ratio: 1 });
  await expect(button(page, "关闭")).toBeInViewport({ ratio: 1 });
  await button(page, "取消").click();
  await open.click();
  await expect(last).toHaveValue("清单项19");
  await last.fill("关闭时不提交");
  await button(page, "确认修改").focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  // 焦点已回到入口时，Enter 会重开详情。两种情况都必须丢弃旧草稿。
  await expect(page.locator('input[value="关闭时不提交"]')).toHaveCount(0);
  expect(methods).not.toContain("PATCH");
});

test("撤销使用保存后的版本，不能覆盖随后发生的编辑", async ({ page }) => {
  const url = api + "/families/" + first.familyId + "/tasks";
  const task = { title: "买菜", taskId: randomUUID(), category: "采购", date: null, completed: false, version: 1 };
  const latest = { ...task, title: "家人改过", version: 3 };
  const writes: unknown[] = [];

  await network(page).route(url, (route) => route.fulfill({ json: [writes.length ? latest : task] }));

  await network(page).route(url + "/" + task.taskId, (route) => {
    writes.push(route.request().postDataJSON());
    return route.fulfill(writes.length === 1
      ? { json: { ...task, title: "买水果", version: 2 } }
      : { status: 409 });
  });

  await visit(page, "/families");
  await login(page);
  await page.getByRole("button", { name: /^稍后安排/ }).click();
  await button(page, "编辑记事：买菜").click();
  await page.getByRole("dialog").getByLabel("记事标题").fill("买水果");
  await button(page, "确认修改").click();
  await button(page, "撤销修改").click();
  await expect(button(page, "编辑记事：家人改过")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "已更新" })).toBeVisible();
  expect(writes).toMatchObject([{ version: 1, title: "买水果" }, { version: 2, title: "买菜" }]);
});

test("切换后到达的旧列表不会覆盖当前家庭", async ({ page }) => {
  const url = api + "/families/" + first.familyId + "/tasks";
  const reply = Promise.withResolvers<void>();
  const old = { taskId: randomUUID(), title: "旧家庭", category: "家务", date: null, version: 1, completed: false };

  await network(page).route(url, async (route) => {
    await reply.promise;
    await route.fulfill({ json: [old] });
  });

  const note = { text: "旧家庭便签", version: 1, editorMemberId: first.memberId };
  await network(page).route(api + "/families/" + first.familyId + "/note", (route) => route.fulfill({ json: note }));
  const loading = network(page).waitForRequest(url);
  await visit(page, "/families");
  await login(page);
  await loading;
  await expect(page.getByLabel("家庭便签")).toHaveValue(note.text);
  await expect(page.getByLabel("家庭便签")).toBeDisabled();
  await expect(button(page, "转为待办")).toBeDisabled();
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: new RegExp(second.name) }).click();
  await expect(page.getByRole("heading", { name: second.name })).toBeVisible();
  await page.getByLabel("记事标题").fill("新家庭草稿");
  const received = network(page).waitForResponse(url);
  reply.resolve();
  await (await received).finished();
  await expect(page.getByText(old.title)).toHaveCount(0);
  await expect(page.getByLabel("记事标题")).toHaveValue("新家庭草稿");
  await expect(page.getByLabel("家庭便签")).toBeEnabled();
  await expect(page.getByLabel("家庭便签")).toHaveValue("");
});

test("生成失败保留手填，重试后可撤销，确认前不会保存", async ({ page }) => {
  const path = api + "/families/" + first.familyId;
  const title = page.getByLabel("记事标题");
  let writes = 0;
  let generations = 0;

  network(page).on("request", (request) => {
    if (request.url() === path + "/task-drafts") {
      generations++;
    }

    if (request.method() === "POST" && request.url() === path + "/tasks") {
      writes++;
    }
  });

  await network(page).route(path + "/task-drafts", (route) =>
    route.fulfill({ status: 201, json: { title: "买牛奶", date: null, category: "采购" } }),
  );
  await network(page).route(path + "/task-drafts", (route) => route.fulfill({ status: 503 }), { times: 1 });
  await visit(page, "/families");
  await login(page);
  await expect(button(page, "智能生成")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /智能添加|生成.+草稿/ })).toHaveCount(0);
  await title.fill("去超市");
  await title.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  await title.press("Shift+Enter");
  await title.pressSequentially("买牛奶");
  await button(page, "添加子项").click();
  const step = page.getByLabel("子项 1", { exact: true });
  await step.fill("不发给模型");
  const assignee = page.getByLabel("负责人", { exact: true });
  await assignee.selectOption(first.memberId);
  const generate = network(page).waitForRequest(path + "/task-drafts");
  await title.press("Enter");
  expect((await generate).postDataJSON()).toEqual({ text: "去超市\n买牛奶", today: expect.any(String) });
  await expect(page.getByRole("alert").filter({ hasText: "未能生成" })).toBeVisible();
  await expect(title).toHaveValue("去超市\n买牛奶");
  await button(page, "智能生成").click();
  await expect(title).toHaveValue("买牛奶");
  await expect(assignee).toHaveValue(first.memberId);
  await expect(step).toHaveValue("不发给模型");
  await expect(page.getByLabel("分类", { exact: true })).toHaveValue("采购");
  await button(page, "撤销生成").click();
  await expect(title).toHaveValue("去超市\n买牛奶");
  await expect(step).toHaveValue("不发给模型");
  expect(generations).toBe(2);
  expect(writes).toBe(0);
});

test("便签转待办可撤销时间，周末留空，手填优先于重试和迟到的建议", async ({ page }) => {
  const path = api + "/families/" + first.familyId;
  const url = path + "/task-drafts";
  const title = page.getByLabel("记事标题");
  const date = page.getByLabel("安排日期");
  const time = page.getByLabel("安排时间");
  const category = page.getByLabel("分类", { exact: true });
  const note = page.getByLabel("家庭便签");
  const text = "明天下午四点去超市买酸奶";
  const draft = { title: "去超市买酸奶", category: "采购", date: "2027-01-02", time: "16:00" };
  const weekend = { title: "去湖边野餐", category: "出游", date: null, time: null };
  let writes = 0;

  network(page).on("request", (request) => {
    if (request.method() === "POST" && request.url() === path + "/tasks") {
      writes++;
    }
  });

  await network(page).route(url, (route) => route.fulfill({ status: 201, json: draft }));
  await visit(page, "/families");
  await login(page);
  await note.fill(text);
  await button(page, "转为待办").click();
  await expect(title).toHaveValue(draft.title);
  await expect(date).toHaveValue(draft.date);
  await expect(time).toHaveValue(draft.time);
  await button(page, "撤销生成").click();
  await expect(title).toHaveValue(text);
  await expect(time).toHaveValue("");
  await expect(note).toHaveValue(text);

  await network(page).route(url, (route) => route.fulfill({ status: 201, json: weekend }), { times: 1 });
  await title.fill("周末去湖边野餐");
  await button(page, "智能生成").click();
  await expect(title).toHaveValue(weekend.title);
  await expect(date).toHaveValue("");
  await expect(time).toBeDisabled();
  await date.fill("2027-01-03");
  await time.fill("09:30");
  await category.selectOption("家务");
  await title.fill(text);
  await button(page, "智能生成").click();
  await expect(title).toHaveValue(draft.title);
  await expect(date).toHaveValue("2027-01-03");
  await expect(time).toHaveValue("09:30");
  await expect(category).toHaveValue("家务");

  const reply = Promise.withResolvers<void>();

  await network(page).route(url, async (route) => {
    await reply.promise;
    await route.fulfill({ status: 201, json: weekend });
  });

  const loading = network(page).waitForRequest(url);
  await button(page, "智能生成").click();
  await loading;
  await title.fill("临时改去菜市场");
  reply.resolve();
  await expect(button(page, "智能生成")).toBeEnabled();
  await expect(title).toHaveValue("临时改去菜市场");
  expect(writes).toBe(0);
});

test("便签末尾的明确分工留在本地，撤销生成可找回全文", async ({ page }) => {
  const path = api + "/families/" + first.familyId;
  const task = "今天18:00去超市买牛奶和鸡蛋";
  const text = task + "，负责人：小雨";

  await network(page).route(path + "/note", (route) =>
    route.fulfill({ json: { text, version: 1, editorMemberId: first.memberId } }),
  );

  await network(page).route(path + "/task-drafts", (route) => {
    expect(route.request().postDataJSON()).toEqual({ text: task, today: expect.any(String) });
    return route.fulfill({ status: 201, json: { title: "买牛奶和鸡蛋", date: null, category: "采购" } });
  });

  await visit(page, "/families");
  await login(page);
  await button(page, "转为待办").click();
  await expect(page.getByLabel("负责人", { exact: true })).toHaveValue(first.memberId);
  await button(page, "撤销生成").click();
  await expect(page.getByLabel("记事标题")).toHaveValue(text);
  await expect(page.getByLabel("家庭便签")).toHaveValue(text);
});

test("从原文预选负责人和生成子项，可撤销，确认时保留手改子项", async ({ page }) => {
  const path = api + "/families/" + first.familyId;
  const text = "明天下午四点由小雨负责去超市买酸奶和燕麦";
  const title = page.getByLabel("记事标题");
  const assignee = page.getByLabel("负责人", { exact: true });
  const firstStep = page.getByLabel("子项 1", { exact: true });
  const secondStep = page.getByLabel("子项 2", { exact: true });
  const draft = { title: "去超市采购", date: "2027-01-02", time: "16:00", category: "采购", steps: ["酸奶", "燕麦"] };
  const confirmed = { ...draft, assigneeId: first.memberId, steps: ["酸奶", "原味燕麦"] };
  const steps = confirmed.steps.map((title) => ({ stepId: randomUUID(), title, done: false }));
  const task = { ...confirmed, taskId: randomUUID(), version: 1, completed: false, steps };
  const writes: unknown[] = [];

  await network(page).route(path + "/task-drafts", (route) => {
    expect(route.request().postDataJSON()).toEqual({ text, today: expect.any(String) });
    return route.fulfill({ status: 201, json: draft });
  });

  await network(page).route(path + "/tasks", (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ json: [] });
    }

    writes.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: task });
  });

  await visit(page, "/families");
  await login(page);
  await title.fill(text);
  await button(page, "智能生成").click();
  await expect(assignee).toHaveValue(first.memberId);
  await expect(firstStep).toHaveValue("酸奶");
  await expect(secondStep).toHaveValue("燕麦");
  await button(page, "撤销生成").click();
  await expect(title).toHaveValue(text);
  await expect(assignee).toHaveValue("");
  await expect(firstStep).toHaveCount(0);
  await expect(secondStep).toHaveCount(0);

  await button(page, "智能生成").click();
  await secondStep.fill("原味燕麦");
  await title.fill(text);
  await button(page, "智能生成").click();
  await expect(title).toHaveValue(draft.title);
  await expect(secondStep).toHaveValue("原味燕麦");
  expect(writes).toHaveLength(0);
  await button(page, "确认添加").click();
  await expect(title).toHaveValue("");
  expect(writes).toEqual([{ ...confirmed, submissionId: expect.stringMatching(/^[a-f0-9-]{36}$/) }]);

  await network(page).route(`${path}/tasks/${task.taskId}/steps/${steps[1].stepId}`, (route) => {
    expect(route.request().method()).toBe("PATCH");
    expect(route.request().postDataJSON()).toEqual({ done: true });
    return route.fulfill({ json: { ...task, steps: [{ ...steps[1], done: true }, steps[0]] } });
  });

  const oats = page.getByRole("checkbox", { name: "原味燕麦" });
  await oats.click();
  await expect(oats).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "酸奶" })).not.toBeChecked();
});

test("读取失败先重试，跨日后新建使用本地今天", async ({ page }) => {
  const url = api + "/families/" + first.familyId + "/tasks";
  const time = new Date(2025, 11, 31, 23, 59);
  await page.clock.install({ time });
  await network(page).route(api + "/auth/email/login", (route) =>
    route.fulfill({ json: { token, expiresAt: new Date(time.getTime() + 3600_000).toISOString() } }),
  );
  await network(page).route(url, (route) => route.fulfill({ status: 503 }), { times: 1 });
  await visit(page, "/families");
  await login(page);
  await expect(button(page, "重新加载记事")).toBeEnabled();
  await expect(button(page, "添加记事")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "家庭成员" })).toBeVisible();
  await button(page, "重新加载记事").click();
  await expect(button(page, "添加记事")).toBeEnabled();
  await page.clock.fastForward(61_000);
  await button(page, "添加采购记事").click();
  await expect(page.getByLabel("安排日期")).toHaveValue("2026-01-01");
});

test.describe("跨年逾期", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  test("按本地午夜移入逾期，完成后移出，取消完成后回到原日期", async ({ page }) => {
    // 此时 UTC 已经进入新年，不能把当地今天已过钟点的记事提前算进逾期。
    await page.clock.install({ time: new Date("2025-12-31T23:59:00-08:00") });
    await network(page).route(api + "/auth/email/login", (route) =>
      route.fulfill({ json: { token, expiresAt: "2026-01-02T00:00:00Z" } }),
    );
    const url = api + "/families/" + first.familyId + "/tasks";
    const tasks = [
      { title: "买牛奶", date: "2025-12-31", time: "08:30" },
      { title: "补纸巾", date: "2025-12-30" },
      { title: "去公园", date: "2026-01-03" },
      { title: "买燕麦", date: null },
      { title: "取面包", date: "2025-12-29", completed: true },
    ].map((item) => ({ taskId: randomUUID(), category: "采购", version: 1, completed: false, ...item }));
    await network(page).route(url, (route) => route.fulfill({ json: tasks }));

    for (const task of tasks) {
      await network(page).route(url + "/" + task.taskId, (route) => {
        expect(route.request().postDataJSON()).toEqual({ completed: !task.completed });
        task.completed = !task.completed;
        return route.fulfill({ json: task });
      });
    }

    await visit(page, "/families");
    await login(page);
    await button(page, "逾期 1").click();
    const rows = page.getByRole("checkbox");
    await expect(rows).toHaveCount(1);
    await expect(rows).toHaveAccessibleName("补纸巾");
    await page.clock.fastForward(61_000);
    await expect(button(page, "逾期 2")).toHaveAttribute("aria-pressed", "true");
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toHaveAccessibleName("补纸巾");
    await expect(rows.last()).toHaveAccessibleName("买牛奶");
    await expect(button(page, "编辑记事：买牛奶")).toContainText("2025年12月31日");
    const upcoming = page.getByRole("button", { name: /去公园/ });
    await upcoming.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(upcoming).toBeFocused();
    await rows.last().click();
    await expect(rows).toHaveCount(1);
    await rows.click();
    await expect(page.getByText("暂无逾期记事", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "逾期", exact: true })).toBeFocused();
    await button(page, "已完成").click();
    await page.getByRole("checkbox", { name: "买牛奶" }).click();
    await button(page, "逾期 1").click();
    await expect(rows).toHaveAccessibleName("买牛奶");
  });
});

test("共享便签冲突保留草稿，核对新版后手动保存", async ({ page }) => {
  const url = api + "/families/" + first.familyId + "/note";
  const note = { version: 1, text: "家人补充的内容", editorMemberId: first.memberId };
  const text = "我的草稿";
  let saves = 0;

  await network(page).route(url, (route) => {
    if (route.request().method() === "GET") {
      return saves ? route.fulfill({ json: note }) : route.fallback();
    }

    expect(route.request().postDataJSON()).toEqual({ text, version: saves++ });
    return saves === 1 ? route.fulfill({ status: 409 }) : route.fulfill({ json: { ...note, version: 2, text } });
  });

  await visit(page, "/families");
  await login(page);
  const editor = page.getByLabel("家庭便签");
  await editor.fill(text);
  await button(page, "保存便签").click();
  await expect(page.getByText(note.text)).toBeVisible();
  await expect(editor).toHaveValue(text);
  await button(page, "保留草稿").click();
  expect(saves).toBe(1);
  await button(page, "保存便签").click();
  await expect(button(page, "保存便签")).toHaveCount(0);
  expect(saves).toBe(2);
});

test.describe("英文浏览器", () => {
  test.use({ locale: "en-GB", timezoneId: "America/Los_Angeles" });

  test("手选语言优先于浏览器，保留登录表单并支持恢复自动", async ({ page }) => {
    await visit(page, "/login");
    await page.getByLabel("Test email").fill("one@example.test");
    await page.getByLabel("Email code").fill("123456");
    await page.getByRole("combobox", { name: "Language" }).selectOption("zh");
    await expect(page.getByLabel("邮箱验证码")).toHaveValue("123456");
    await expect(page.getByLabel("测试邮箱")).toHaveValue("one@example.test");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await page.getByRole("combobox", { name: "语言" }).selectOption("auto");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(button(page, "Sign in")).toBeVisible();
  });

  test("跨年邀请按本地时区显示，切换语言保留同一到期时间", async ({ page }) => {
    const invitation = {
      invitationId: randomUUID(), createdAt: "2030-12-31T02:30:00.000Z", expiresAt: "2031-01-01T02:30:00.000Z",
    };
    await network(page).route(`${api}/families/${first.familyId}/invitations`, (route) => route.fulfill({ json: [invitation] }));
    await visit(page, "/login");
    await page.getByLabel("Test email").fill("one@example.test");
    await page.getByLabel("Email code").fill("123456");
    await button(page, "Sign in").click();
    await button(page, "Switch family").click();
    await page.getByRole("link", { name: "Invitations" }).click();
    await button(page, "View active invitations").click();
    const expiry = page.locator("time");
    await expect(expiry).toHaveText(/Dec 31, 2030.*18:30/);
    await switchLanguage(page, "zh");
    await expect(expiry).toHaveText(/2030年12月31日.*18:30/);
    await expect(expiry).toHaveAttribute("datetime", invitation.expiresAt);
  });

  test("英文桌面切换语言保留草稿并按原分类契约保存", async ({ page }) => {
    const url = api + "/families/" + first.familyId + "/tasks";
    const draft = { title: "周末野餐", category: "采购", date: "2028-02-29", time: "16:00" };

    await network(page).route(url, (route) => {
      if (route.request().method() === "GET") {
        return route.fulfill({ json: [] });
      }

      expect(route.request().postDataJSON()).toEqual({ ...draft, submissionId: expect.stringMatching(/^[a-f0-9-]{36}$/) });
      return route.fulfill({ status: 201, json: { ...draft, taskId: randomUUID(), version: 1, completed: false } });
    });

    await visit(page, "/login");
    await page.getByLabel("Test email").fill("one@example.test");
    await page.getByLabel("Email code").fill("123456");
    await button(page, "Sign in").click();
    await expect(page.getByRole("heading", { name: first.name })).toBeVisible();
    await expect(button(page, "Add task")).toBeEnabled();
    await button(page, "Add task to Shopping").click();
    await page.getByLabel("Task title").fill(draft.title);
    await page.getByLabel("Scheduled date").fill(draft.date);
    await page.getByLabel("Scheduled time").fill(draft.time);
    await page.getByLabel("Family note").fill("Milk");
    await switchLanguage(page, "zh");
    await expect(page.getByLabel("记事标题")).toHaveValue(draft.title);
    await expect(page.getByLabel("家庭便签")).toHaveValue("Milk");
    await expect(page.getByLabel("分类", { exact: true })).toHaveValue("采购");
    await switchLanguage(page, "en");
    await button(page, "Add task").click();
    await expect(button(page, "Edit task: 周末野餐")).toContainText("16:00");
    await expect(button(page, "2028-02-29, 1 open task")).toBeVisible();
    await expect(button(page, "2028-02-28, 0 open tasks")).toBeVisible();
  });
});

test("存储不可用时仍可切换，已有报错随界面翻译", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } });
  });

  await network(page).route(api + "/auth/email/login", (route) => route.fulfill({ status: 401 }));
  await visit(page, "/login");
  await page.getByLabel("测试邮箱").fill("one@example.test");
  await page.getByLabel("邮箱验证码").fill("123456");
  await button(page, "登录").click();
  await expect(page.getByText("验证码无效或已过期，请重新输入。")).toBeVisible();
  await page.getByRole("combobox", { name: "语言" }).selectOption("en");
  await expect(page.getByText(/Couldn’t save language/)).toBeVisible();
  await expect(page.getByText(/Invalid or expired code/)).toBeVisible();
});

test.describe("未支持的浏览器语言", () => {
  test.use({ locale: "ja-JP" });

  test("忽略失效的偏好并回退简体中文", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("dayweave.language", "unknown"));
    await visit(page, "/login");
    await expect(page.getByRole("combobox", { name: "语言" })).toHaveValue("auto");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  });
});

test("前台定时刷新不回滚刚完成的勾选，断网提示过期，重入不沿用旧身份", async ({ page }) => {
  const path = api + "/families/" + first.familyId;
  const task = { title: "拿钥匙", taskId: randomUUID(), category: "家务", date: null, completed: false, version: 1 };
  await page.clock.install();
  await network(page).route(path + "/tasks", (route) => route.fulfill({ json: [task] }));
  await network(page).route(path + "/tasks/" + task.taskId, (route) => route.fulfill({ json: { ...task, completed: true } }));
  await visit(page, "/families");
  await login(page);
  await button(page, "全部安排").click();
  const checkbox = page.getByRole("checkbox", { name: task.title });
  await expect(checkbox).toBeVisible();
  const gate = Promise.withResolvers<void>();
  const started = Promise.withResolvers<void>();
  let reads = 0;

  await network(page).route(path + "/tasks", async (route) => {
    reads++;
    started.resolve();
    await gate.promise;
    await route.fallback();
  });

  const person = { memberId: first.memberId, displayName: "新称呼", role: "owner", hasAccount: true };
  await network(page).route(path + "/members", (route) => route.fulfill({ json: [person] }));
  await page.evaluate(() => Object.defineProperty(document, "hidden", { configurable: true, value: true }));
  await page.clock.fastForward(30_000);
  expect(reads).toBe(0);
  await page.evaluate(() => Reflect.deleteProperty(document, "hidden"));
  await page.clock.fastForward(30_000);
  await started.promise;
  await checkbox.click();
  await expect(checkbox).toBeChecked();
  gate.resolve();
  await expect(page.getByRole("button", { name: /新称呼/ }).first()).toBeVisible();
  await expect(checkbox).toBeChecked();

  const focus = () => page.evaluate(() => { window.dispatchEvent(new Event("focus")); });
  await network(page).route(path + "/tasks", (route) => route.abort());
  await focus();
  await expect(page.getByText(/内容可能已过期/)).toBeVisible();
  await expect(checkbox).toBeChecked();
  const delayed = Promise.withResolvers<void>();
  await network(page).route(path + "/tasks", (route) => delayed.promise.then(() => route.abort()), { times: 1 });
  const reading = network(page).waitForResponse(path + "/members");
  await focus();
  await reading;
  await network(page).route(path + "/members", (route) => route.fulfill({ json: [{ ...person, memberId: randomUUID() }] }));
  await focus();
  delayed.resolve();
  await expect(page.getByText(/家庭或成员已不可访问/)).toBeVisible();
  await expect(checkbox).toHaveCount(0);
});

test("重新聚焦时发现记事版本变化，保留未提交的编辑", async ({ page }) => {
  const path = api + "/families/" + first.familyId + "/tasks";
  const task = { title: "打扫厨房", taskId: randomUUID(), category: "家务", date: null, completed: false, version: 1 };
  await network(page).route(path, (route) => route.fulfill({ json: [task] }));
  await visit(page, "/families");
  await login(page);
  await button(page, "全部安排").click();
  await button(page, "编辑记事：打扫厨房").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("记事标题").fill("擦灶台");
  await network(page).route(path, (route) => route.fulfill({ json: [{ ...task, title: "洗锅", version: 2 }] }));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(dialog.getByRole("alert")).toContainText("记事已更新");
  await expect(dialog.getByLabel("记事标题")).toHaveValue("擦灶台");
  await button(page, "关闭").click();
  await expect(button(page, "编辑记事：洗锅")).toBeVisible();
});

test("保存响应迟到时，已被刷新读到的记事不会重复出现", async ({ page }) => {
  const path = api + "/families/" + first.familyId;
  const task = { title: "散步", taskId: randomUUID(), category: "其他", date: null, completed: false, version: 1 };
  const gate = Promise.withResolvers<void>();
  await visit(page, "/families");
  await login(page);
  await expect(button(page, "添加记事")).toBeEnabled();
  await network(page).route(path + "/tasks", (route) => route.request().method() === "GET"
    ? route.fulfill({ json: [task] })
    : gate.promise.then(() => route.fulfill({ status: 201, json: task })));
  await page.getByLabel("记事标题").fill(task.title);
  await button(page, "添加记事").click();
  await expect(button(page, "添加记事")).toBeDisabled();
  const note = { text: "已同步", version: 1, editorMemberId: first.memberId };
  await network(page).route(path + "/note", (route) => route.fulfill({ json: note }));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByLabel("家庭便签")).toHaveValue(note.text);
  gate.resolve();
  await expect(page.getByLabel("记事标题")).toHaveValue("");
  await expect(button(page, "编辑记事：散步")).toHaveCount(1);
});

test("每周安排需有首日，手选次数与日期不被生成、撤销或语言切换覆盖", async ({ page }) => {
  await page.setViewportSize({ width: 1050, height: 760 });
  await network(page).route(api + "/families/" + first.familyId + "/task-drafts", (route) =>
    route.fulfill({ json: { title: "钢琴课", category: "孩子", date: null } }),
  );
  await visit(page, "/login");
  await login(page);
  await expect(button(page, "添加记事")).toBeEnabled();
  await page.getByLabel("记事标题").fill("上钢琴课");
  const repeat = page.getByLabel("重复安排");
  await expect(repeat).toHaveValue("");
  await repeat.selectOption("12");
  await button(page, "添加 12 次").click();
  await expect(page.getByText("请选择首次日期")).toBeVisible();
  const date = page.getByLabel("安排日期");
  await date.fill("9999-12-31");
  await expect(page.getByText("请选择更早的日期或减少次数")).toBeVisible();
  await date.fill("2027-12-30");
  await button(page, "智能生成").click();
  await expect(page.locator('time[datetime="2028-01-06"]')).toBeVisible();
  await button(page, "撤销生成").click();
  await expect(date).toHaveValue("2027-12-30");
  await switchLanguage(page, "en");
  await expect(page.getByLabel("Repeat", { exact: true })).toHaveValue("12");
  await expect(page.getByRole("status").locator("time")).toHaveCount(12);
  await button(page, "Hide details").click();
  await expect(button(page, "Add 12 tasks")).toBeVisible();
});

test("轮值成员离组后保留草稿，切换语言、改回固定负责人仍可继续编辑", async ({ page }) => {
  const me = { memberId: first.memberId, displayName: "小雨", role: "owner", hasAccount: true };
  const child = { memberId: randomUUID(), displayName: "小星", role: "member", hasAccount: false };
  const roster = [me, child];
  await network(page).route(api + "/families/" + first.familyId + "/members", (route) => route.fulfill({ json: roster }));
  await visit(page, "/login");
  await login(page);
  await expect(button(page, "添加记事")).toBeEnabled();
  await page.getByLabel("记事标题").fill("浇花");
  await page.getByLabel("安排日期").fill("2028-02-29");
  await page.getByLabel("重复安排").selectOption("3");
  await page.getByLabel("负责人", { exact: true }).selectOption("rotation");
  const order = page.getByRole("group", { name: "轮值顺序" });
  await order.getByRole("button", { name: "小星", exact: true }).click();
  await order.getByRole("button", { name: "小雨", exact: true }).click();
  await button(page, "前移小雨").click();
  await expect(page.getByRole("status").locator("time")).toContainText(["小雨", "小星", "小雨"]);
  roster.pop();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(order).toContainText("请移除已离组的家人");
  await switchLanguage(page, "en");
  await expect(page.getByLabel("Task title")).toHaveValue("浇花");
  await page.getByLabel("Assignee", { exact: true }).selectOption(first.memberId);
  await expect(button(page, "Add 3 tasks")).toBeVisible();
});

test("个人空间拒绝迟到的旧列表，同时保留旧请求的会话过期信号", async ({ page }) => {
  const path = api + "/plan-shares";
  const plan = { planId: randomUUID(), title: "练琴", date: null, time: null, completed: false, version: 1, trashedAt: null };
  const snapshot = { plans: [{ ...plan, grants: [] }], people: [], received: [] };
  const saved = { ...plan, version: 2, completed: true };
  let current = snapshot;

  await network(page).route(path, (route) => route.fulfill({ json: current }));

  await network(page).route(api + "/personal-plans/" + plan.planId, (route) => {
    current = { ...snapshot, plans: [{ ...saved, grants: [] }] };
    return route.fulfill({ json: saved });
  });

  await page.addInitScript((value) => sessionStorage.setItem("dayweave.session", value), token);
  await visit(page, "/personal");
  await button(page, "全部安排").click();
  const box = page.getByRole("checkbox", { name: plan.title });
  await expect(box).toBeVisible();

  const stale = Promise.withResolvers<void>();
  const expired = Promise.withResolvers<void>();
  const refresh = button(page, "刷新列表");

  for (const gate of [expired, stale]) {
    await network(page).route(path, async (route) => {
      await gate.promise;
      await route.fulfill(gate === stale ? { json: snapshot } : { status: 401 });
    }, { times: 1 });

    const started = network(page).waitForRequest(path);
    await refresh.click();
    await started;
  }

  await box.click();
  await page.getByRole("button", { name: /^已完成/ }).click();
  await expect(box).toBeChecked();
  await expect(box).toBeEnabled();
  const delivered = network(page).waitForResponse(path);
  stale.resolve();
  await (await delivered).finished();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(box).toBeChecked();
  expired.resolve();
  await expect(page).toHaveURL(address("/login"));
});

test("个人计划写入冲突不自动重试，恢复页面时重新读取并清除提示", async ({ page }) => {
  const path = api + "/plan-shares";
  const plan = { planId: randomUUID(), title: "买书", date: null, time: null, completed: false, version: 1, trashedAt: null };
  let writes = 0;
  let changed = false;

  await network(page).route(path, (route) => route.fulfill({
    json: { plans: [{ ...plan, grants: [], completed: changed, version: changed ? 2 : 1 }], people: [], received: [] },
  }));

  await network(page).route(api + "/personal-plans/" + plan.planId, (route) => {
    writes++;
    return route.fulfill({ status: 409 });
  });

  await page.addInitScript((value) => sessionStorage.setItem("dayweave.session", value), token);
  await visit(page, "/personal");
  await button(page, "全部安排").click();
  const box = page.getByRole("checkbox", { name: plan.title });
  await box.click();
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("计划已变更");
  await expect(box).not.toBeChecked();
  const resume = Promise.withResolvers<void>();

  await network(page).route(path, async (route) => {
    await resume.promise;
    await route.fallback();
  });

  const started = network(page).waitForRequest(path);
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await started;
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(alert).toContainText("计划已变更");
  changed = true;
  resume.resolve();
  await page.getByRole("button", { name: /^已完成/ }).click();
  await expect(box).toBeChecked();
  await expect(alert).toHaveCount(0);
  expect(writes).toBe(1);
});

for (const status of [401, 403, 404]) {
  test(`通知接口 ${status} 直接清除桌面，即使其余读取仍成功`, async ({ page }) => {
    const release = Promise.withResolvers<void>();

    await network(page).route("**/changes*", async (route) => {
      await release.promise;
      const after = new URL(route.request().url()).searchParams.has("after");
      await route.fulfill(after ? { status } : { json: { revision: randomUUID() } });
    });

    await visit(page, "/families");
    await login(page);
    await expect(button(page, "添加记事")).toBeEnabled();
    release.resolve();
    await expect(page.locator("[data-desk]")).toHaveCount(0);

    if (status === 401) {
      await expect(page).toHaveURL(address("/login"));
    } else {
      await expect(page.getByText(status === 403 ? /当前账号无权操作/ : /家庭或成员已不可访问/)).toBeVisible();
    }
  });
}

test("订阅成功后保存期间失去家庭权限，重连首次 404 也清除桌面", async ({ page }) => {
  const task = { title: "散步", taskId: randomUUID(), category: "其他", date: null, completed: false, version: 1 };
  const release = Promise.withResolvers<void>();
  const watching = Promise.withResolvers<void>();
  let removed = false;

  await network(page).route("**/changes*", async (route) => {
    if (new URL(route.request().url()).searchParams.has("after")) {
      watching.resolve();
      await release.promise;
      return route.abort();
    }

    return route.fulfill(removed ? { status: 404 } : { json: { revision: randomUUID() } });
  });

  await network(page).route(api + "/families/" + first.familyId + "/tasks", async (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ json: [] });
    }

    await release.promise;
    return route.fulfill({ status: 201, json: task });
  });

  await visit(page, "/families");
  await login(page);
  await watching.promise;
  await page.getByLabel("记事标题").fill(task.title);
  await button(page, "添加记事").click();
  await expect(button(page, "添加记事")).toBeDisabled();
  removed = true;
  release.resolve();
  await expect(page.locator("[data-desk]")).toHaveCount(0);
  await expect(page.getByText(/家庭或成员已不可访问/)).toBeVisible();
});

test("偏好保存失败可重试，版本冲突不会自动覆盖其他设备", async ({ page }) => {
  await visit(page, "/families");
  await login(page);
  await button(page, "设置").click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("status")).toHaveText("已同步");
  let writes = 0;

  await network(page).route("**/api/auth/profile", (route) => {
    if (route.request().method() === "PATCH") {
      writes++;

      if (writes === 1) {
        return route.abort();
      }

      if (writes === 3) {
        return route.fulfill({ status: 409 });
      }
    }

    return route.fallback();
  });

  await button(page, "深色").click();
  await expect(panel.getByRole("alert")).toContainText("同步失败");
  await expect(button(page, "深色")).toHaveAttribute("aria-pressed", "true");
  await button(page, "重试保存").click();
  await expect(panel.getByRole("status")).toHaveText("已同步");
  await button(page, "浅色").click();
  await expect(panel.getByRole("alert")).toContainText("其他设备已修改设置");
  await expect(button(page, "浅色")).toBeDisabled();
  await button(page, "重新加载").click();
  await expect(panel.getByRole("status")).toHaveText("已同步");
  await expect(button(page, "深色")).toHaveAttribute("aria-pressed", "true");
  expect(writes).toBe(3);
});

test("保存响应迟到时保留昵称中正在输入的空格", async ({ page }) => {
  await visit(page, "/families");
  await login(page);
  await button(page, "个人中心").click();
  const input = page.getByLabel("昵称", { exact: true });
  const release = Promise.withResolvers<void>();

  await network(page).route("**/api/auth/profile", async (route) => {
    await release.promise;
    return route.fallback();
  });

  const saving = network(page).waitForRequest((req) => req.url().endsWith("/auth/profile") && req.method() === "PATCH");
  await input.fill("L");
  await saving;
  await input.fill("Li ");
  release.resolve();
  await expect(page.getByRole("dialog").getByRole("status")).toHaveText("已同步");
  await expect(input).toHaveValue("Li ");
  await input.pressSequentially("Ming");
  await input.blur();
  await expect(page.getByRole("dialog").getByRole("status")).toHaveText("已同步");
  await expect(input).toHaveValue("Li Ming");
});

test("消息被回收时核对列表并保留家庭草稿", async ({ page }) => {
  let removed = false;
  const message = {
    id: randomUUID(), taskId: randomUUID(), actorName: "小满", title: "接送",
    date: null, time: null, createdAt: new Date().toISOString(), readAt: null,
    requestVersion: 2, taskVersion: 3, kind: "accepted", status: "accepted",
  };
  await network(page).route("**/notifications?*", (route) => route.fulfill({
    json: { items: removed ? [] : [message], nextCursor: null, unreadCount: removed ? 0 : 1 },
  }));

  await network(page).route("**/notifications/*/read", (route) => {
    removed = true;
    return route.fulfill({ status: 404 });
  });

  await visit(page, "/families");
  await login(page);
  const title = page.getByLabel("记事标题");
  await title.fill("未保存的晚餐计划");
  await button(page, "消息中心").click();
  await button(page, "标为已读").click();
  await expect(page.getByText("还没有与你相关的消息")).toBeVisible();
  await button(page, "消息中心").click();
  await expect(title).toHaveValue("未保存的晚餐计划");
});

for (const total of [1, 10, 100]) {
  test(`消息面板适应 ${total} 条记录，翻页不重复并保留键盘出口`, async ({ page }) => {
    const kinds = ["rescheduled", "assigned", "unassigned", "accepted"];
    const longTitle = "接孩子".repeat(30);
    const items = Array.from({ length: total }, (_, i) => ({
      id: randomUUID(), taskId: randomUUID(), actorName: "小满", title: i ? `接送 ${i}` : longTitle,
      date: "2028-05-07", time: "14:30", endTime: "16:00", createdAt: new Date().toISOString(), readAt: null,
      requestVersion: 2, taskVersion: 3, responsible: i % 2 !== 0, kind: kinds[i % kinds.length], status: kinds[i % kinds.length],
    }));

    await network(page).route("**/notifications?*", (route) => {
      const offset = Number(new URL(route.request().url()).searchParams.get("cursor"));
      const end = offset + 20;
      return route.fulfill({
        json: { items: items.slice(offset, end), nextCursor: end < total ? String(end) : null, unreadCount: total },
      });
    });

    await visit(page, "/families");
    await login(page);
    const bell = button(page, "消息中心");
    await bell.click();
    const rows = page.locator("[data-notification]");
    await expect(rows).toHaveCount(Math.min(20, total));
    await expect(bell.locator("[aria-hidden=true]").last()).toHaveText(total > 99 ? "99+" : String(total));
    await expect(rows.first()).toContainText("小满调整了安排时间");
    await expect(rows.first()).toContainText("14:30–16:00");
    await expect(rows.first()).toContainText("当前不由你负责");
    await expect(rows.first().getByTitle(longTitle)).toHaveCSS("-webkit-line-clamp", "2");
    await expect(rows.locator("[data-inspect]")).toHaveCount(0);

    if (total > 1) {
      await expect(rows.nth(1)).toContainText("小满将任务分配给了你");
      await expect(rows.nth(2)).toContainText("小满解除了你的任务分配");
    }

    const panel = page.locator("#family-inbox");
    const layout = await panel.evaluate((el) => ({
      fraction: el.clientHeight / window.innerHeight,
      fits: [...el.querySelectorAll("[data-notification]")].every((row) => row.scrollWidth <= row.clientWidth),
    }));
    expect(layout.fits).toBe(true);
    expect(layout.fraction).toBeLessThan(total === 1 ? 0.6 : 1);

    for (let offset = 20; offset < total; offset += 20) {
      await button(page, "加载更多").click();
      await expect(rows).toHaveCount(Math.min(offset + 20, total));
      await expect(rows.nth(offset)).toBeFocused();
    }

    await expect(button(page, "加载更多")).toHaveCount(0);
    expect(await rows.evaluateAll((list) => list.map((row) => row.getAttribute("data-notification"))))
      .toEqual(items.map((item) => item.id));
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(bell).toBeFocused();
  });
}
