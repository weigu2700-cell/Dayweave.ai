import { checkCalendarDraft } from "@dayweave/workspace/test/calendar";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { _electron, type ElectronApplication, type Page } from "playwright";
import { expect } from "playwright/test";

async function mockWorkspace(app: ElectronApplication) {
  const email = "desktop@example.test";
  const token = "a".repeat(43);
  const member = { memberId: randomUUID(), displayName: "小林", role: "owner" };
  const home = { ...member, familyId: randomUUID(), name: "桌面测试之家" };
  const path = "/api/families/" + home.familyId;
  // 仅替换主进程的出站 HTTP，真实走渲染器、协议代理和本地资源，不访问用户服务。

  await app.evaluate(
    (_electron, { home, member, path, email, token }) => {
      const data = new Map<string, unknown>([
        ["/api/plan-shares", { plans: [], people: [], received: [] }],
        ["/api/families", [home]],
        [path, home],
        [path + "/members", [{ ...member, hasAccount: true }]],
        [path + "/tasks", []],
        [path + "/polls", []],
        [path + "/notifications", { items: [], unreadCount: 0, nextCursor: null }],
        ["/api/personal-goals", []],
        [path + "/note", { text: "", version: 0, editorMemberId: null }],
      ]);
      let profile = {
        email,
        nickname: "小林",
        avatarColor: "indigo",
        theme: "system",
        accent: "indigo",
        language: null,
        calendarView: "week",
        reduceMotion: false,
        version: 1,
      };

      globalThis.fetch = async (input, init) => {
        const req = new Request(input, init);
        const url = new URL(req.url);

        if (url.origin !== "http://127.0.0.1:4000") {
          return Response.error();
        }

        if (
          url.pathname === "/api/auth/email/login" &&
          req.method === "POST" &&
          (await req.json()).email === email
        ) {
          return Response.json({ token, expiresAt: new Date(Date.now() + 3600000).toISOString() });
        }

        if (req.headers.get("authorization") !== "Bearer " + token) {
          return new Response(null, { status: 401 });
        }

        if (url.pathname === "/api/auth/profile") {
          if (req.method === "PATCH") {
            const patch = await req.json();

            if (patch.version !== profile.version) {
              return new Response(null, { status: 409 });
            }

            profile = { ...profile, ...patch, version: profile.version + 1 };
          }

          return Response.json(profile);
        }

        if (url.pathname === path + "/changes") {
          if (url.searchParams.has("after")) {
            return new Promise<Response>((_, reject) => {
              req.signal.addEventListener("abort", () => reject(req.signal.reason), { once: true });
            });
          }

          return Response.json({ revision: home.familyId });
        }

        if (req.method === "GET" && data.has(url.pathname)) {
          return Response.json(data.get(url.pathname));
        }

        return new Response(null, { status: 404 });
      };
    },
    { home, member, path, email, token },
  );

  return email;
}

async function verifyProtocol(app: ElectronApplication) {
  // 用 Electron 的网络栈访问真实协议。无凭据的合法请求由模拟服务返回 401，本地拒绝应返回 403。
  const statuses = await app.evaluate(async ({ BrowserWindow }) => {
    const target = BrowserWindow.getAllWindows()[0].webContents.session;
    const api = "dayweave://app/api/auth/profile";
    const status = async (url: string, init?: RequestInit) => (await target.fetch(url, init)).status;
    return {
      valid: await status(api),
      host: await status("dayweave://other/api/auth/profile"),
      origin: await status(api, { headers: { Origin: "https://example.test" } }),
      method: await status(api, { method: "PUT" }),
      body: await status(api, { method: "POST", body: "text" }),
      path: await status("dayweave://app/api/auth%2Fprofile"),
      file: await status("dayweave://app/package.json"),
    };
  });

  assert.deepEqual(statuses, { valid: 401, host: 403, origin: 403, method: 403, body: 403, path: 403, file: 403 });
}

test("桌面本地协议隔离渲染，登录后可访问家庭日历并同步设置", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "dw-desktop-"));
  let app: ElectronApplication | undefined;

  t.after(async () => {
    try {
      await app?.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  let page: Page;
  let email: string;

  try {
    app = await _electron.launch({ chromiumSandbox: true, args: ["out/test/main/hidden.js", "--user-data-dir=" + directory] });
    email = await mockWorkspace(app);

    await app.evaluate(async ({ app }) => {
      await app.whenReady();
      app.emit("dayweave:test-open");
    });

    page = await app.firstWindow({ timeout: 10000 });
  } catch (cause) {
    throw new Error("未执行桌面交互验收，Electron 窗口未就绪，请检查图形会话和 Electron 安装", { cause });
  }

  page.setDefaultTimeout(5000);
  await page.setViewportSize({ width: 1120, height: 760 });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("combobox").selectOption("en");
  await expect(page.getByRole("heading", { name: "Sign in to DayWeave" })).toBeVisible();
  assert.equal(page.url(), "dayweave://app/#/login");
  assert.equal(await page.evaluate(() => "require" in window || "process" in window), false);
  const win = await app.browserWindow(page);
  assert.equal(await win.evaluate((window) => window.isVisible()), false);
  const prefs = await win.evaluate((window) => window.webContents.getLastWebPreferences());
  assert.equal(prefs?.sandbox, true);
  assert.equal(prefs?.contextIsolation, true);
  assert.equal(prefs?.nodeIntegration, false);
  await verifyProtocol(app);

  await page.getByRole("combobox").selectOption("zh");
  await page.getByLabel("测试邮箱").fill(email);
  await page.getByLabel("邮箱验证码").fill("123456");
  const subscribed = page.waitForRequest(/\/changes\?after=/);
  await button("登录").click();
  await subscribed;
  await expect(page.getByRole("heading", { name: "桌面测试之家" })).toBeVisible();
  assert.equal(page.url(), "dayweave://app/#/families");

  await t.test("周历保留视图，预填空档并拦截无效结束时间", async () => {
    await checkCalendarDraft(page);
  });

  await button("家庭日历").click();
  await expect(page.getByRole("region", { name: "家庭日历" })).toBeVisible();

  await button("设置").click();
  const dialog = page.getByRole("dialog");
  await button("深色").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await dialog.getByLabel("语言").selectOption("en");
  await expect(dialog.getByRole("status")).toHaveText("Synced");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("region", { name: "Family calendar" })).toBeVisible();
  await page.getByRole("link", { name: "Me", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Personal space" })).toBeVisible();
  assert.equal(page.url(), "dayweave://app/#/personal");
});
