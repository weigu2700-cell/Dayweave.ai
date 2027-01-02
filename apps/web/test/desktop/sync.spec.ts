import { webOrigin } from "../fixtures/web-origin";
import { launchDesktop } from "../fixtures/desktop";
import { expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { button, createHome, heading, invite, joinHome } from "../stack/family-helpers";

async function login(page: Page, email: string, inbox: string) {
  await page.getByLabel("测试邮箱").fill(email);
  await button(page, "获取验证码").click();
  await expect(page.getByRole("status")).toContainText("收件箱");
  await page.getByLabel("邮箱验证码").fill(await readFile(join(inbox, email), "utf8"));
  await button(page, "登录").click();
  await expect(heading(page, "个人空间")).toBeVisible();
}

async function addTask(page: Page, title: string, start: string, end: string, owner: string) {
  await button(page, "添加孩子记事").click();
  await page.getByLabel("记事标题").fill(title);
  await page.getByLabel("安排时间").fill(start);
  await page.getByLabel("结束时间", { exact: true }).fill(end);
  await page.getByLabel("负责人", { exact: true }).selectOption({ label: owner });
  await button(page, "添加记事").click();
  await expect(button(page, "编辑记事：" + title)).toBeVisible();
}

// 聚焦窗口也会重读，必须同时看到对端已有游标的订阅返回。
function nextNotification(page: Page) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname.endsWith("/changes") && url.searchParams.has("after") && response.status() === 200;
  }, { timeout: 10_000 });
}

async function redirectLocalApi(app: ElectronApplication, api: string) {
  // 只在测试主进程中替换固定回环端口。协议校验、认证头、请求体和服务端响应保持真实。
  await app.evaluate((_, target) => {
    const send = globalThis.fetch;

    globalThis.fetch = (input, init) => {
      if (typeof input !== "string" || !input.startsWith("http://127.0.0.1:4000/api/")) {
        throw new Error("桌面测试仅允许隔离服务请求");
      }

      const url = new URL(input);
      return send(target + url.pathname + url.search, init);
    };
  }, api);
}

test("双账号在 Chrome 和 Electron 互建记事，桌面日历显示准确的冲突时间", async ({ page: web }) => {
  const { STACK_API: api, STACK_INBOX: inbox } = process.env;

  if (!api || !/^http:\/\/127\.0\.0\.1:\d+$/.test(api) || !inbox) {
    throw new Error("请通过服务端专用桌面联调配置运行");
  }

  await web.route("**/*", (route) => {
    const url = new URL(route.request().url());

    if (url.origin === "http://localhost:3000") {
      return route.continue({ url: webOrigin() + url.pathname + url.search });
    }

    if (url.origin === "http://127.0.0.1:4000") {
      return route.continue({ url: api + url.pathname + url.search });
    }

    return route.abort();
  });

  // 失败时仅记录来源端、方法与响应状态，不保留邀请码、请求体和实际路径。
  const responses: string[] = [];

  function observe(page: Page, name: string) {
    page.on("response", (response) => {
      if (new URL(response.url()).pathname.startsWith("/api/")) {
        responses.push([name, response.request().method(), response.status()].join(" "));
      }
    });
  }

  const dir = await mkdtemp(join(tmpdir(), "dayweave-stack-"));
  let client: ElectronApplication | undefined;

  try {
    client = await launchDesktop(dir);
    await redirectLocalApi(client, api);

    await client.evaluate(async ({ app }) => {
      await app.whenReady();
      app.emit("dayweave:test-open");
    });

    const page = await client.firstWindow({ timeout: 10000 });
    observe(web, "web");
    observe(page, "desktop");
    page.setDefaultTimeout(10_000);
    await page.getByRole("combobox").selectOption("zh");
    await login(page, "desktop@example.test", inbox);
    await createHome(page);
    const code = await invite(page);
    await page.goBack();
    await expect(button(page, "添加记事")).toBeVisible();
    await web.goto("http://localhost:3000/login");
    await login(web, "web@example.test", inbox);
    await joinHome(web, code);

    // 两次读回都应早于 30 秒兜底轮询，期间不手动刷新。
    await Promise.all([nextNotification(page), addTask(web, "跨端读书", "09:00", "10:00", "小雨")]);
    await expect(button(page, "编辑记事：跨端读书")).toBeVisible();
    await Promise.all([nextNotification(web), addTask(page, "桌面练琴", "09:30", "12:00", "小雨（我）")]);
    await expect(button(web, "编辑记事：桌面练琴")).toBeVisible();
    // 只模拟文档焦点，不激活系统窗口。
    const cdp = await client.context().newCDPSession(page);
    await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true);
    await button(page, "家庭日历").click();
    const group = button(page, "2 项安排");
    await group.scrollIntoViewIfNeeded();
    await page.mouse.move(1, 1);
    await group.hover();
    await expect(page.getByRole("dialog")).toContainText("09:30–10:00");
    await page.keyboard.press("Escape");
    // 从桌面端发起交接，Web 阅读后责任不变，接受后原端收到结果。
    await button(page, "家庭首页").click();
    await button(page, "编辑记事：桌面练琴").click();
    await button(page, "请求接手").click();
    await page.getByLabel("接手人", { exact: true }).selectOption({ label: "小满" });
    await Promise.all([nextNotification(web), button(page, "发送请求").click()]);
    await expect(button(web, "消息中心")).toContainText("1");
    await button(web, "消息中心").click();
    await button(web, "标为已读").click();
    await expect(button(web, "消息中心")).not.toContainText("1");
    await expect(web.getByRole("button", { name: /待协调\s*1/ })).toBeVisible();
    await button(web, "查看交接").click();
    await Promise.all([nextNotification(page), button(web, "接手").click()]);
    await expect(button(page, "消息中心")).toContainText("1");
    await button(page, "消息中心").click();
    await expect(page.getByText("小满已接手")).toBeVisible();
    await button(page, "设置").click();
    await button(page, "深色").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("dialog").getByLabel("语言").selectOption("en");
    await expect(page.getByRole("dialog").getByRole("status")).toHaveText("Synced");
  } catch (error) {
    await test.info().attach("http-status", { body: responses.join("\n"), contentType: "text/plain" });
    throw error;
  } finally {
    try {
      await client?.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
});
