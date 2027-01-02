import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { _electron, type ElectronApplication } from "playwright";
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

test("桌面本地协议隔离渲染，登录后可访问家庭日历并同步设置", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "dw-desktop-"));
  const app = await _electron.launch({ args: [".", "--user-data-dir=" + directory] });

  t.after(async () => {
    await app.close();
    rmSync(directory, { recursive: true, force: true });
  });

  const page = await app.firstWindow({ timeout: 10000 });
  page.setDefaultTimeout(5000);
  const email = await mockWorkspace(app);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("combobox").selectOption("en");
  await expect(page.getByRole("heading", { name: "Sign in to DayWeave" })).toBeVisible();
  assert.equal(page.url(), "dayweave://app/#/login");
  assert.equal(await page.evaluate(() => "require" in window || "process" in window), false);
  const win = await app.browserWindow(page);
  const prefs = await win.evaluate((window) => window.webContents.getLastWebPreferences());
  assert.equal(prefs?.sandbox, true);
  assert.equal(prefs?.contextIsolation, true);
  assert.equal(prefs?.nodeIntegration, false);

  await page.getByRole("combobox").selectOption("zh");
  await page.getByLabel("测试邮箱").fill(email);
  await page.getByLabel("邮箱验证码").fill("123456");
  const subscribed = page.waitForRequest(/\/changes\?after=/);
  await button("登录").click();
  await subscribed;
  await expect(page.getByRole("heading", { name: "桌面测试之家" })).toBeVisible();
  assert.equal(page.url(), "dayweave://app/#/families");
  await button("家庭日历").click();
  await expect(page.getByRole("region", { name: "家庭日历" })).toBeVisible();

  await button("设置").click();
  const dialog = page.getByRole("dialog");
  await button("深色").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await dialog.getByLabel("语言").selectOption("en");
  await expect(dialog.getByRole("status")).toHaveText("Synced");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Family calendar" })).toBeVisible();
  await page.getByRole("link", { name: "Me", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Personal space" })).toBeVisible();
  assert.equal(page.url(), "dayweave://app/#/personal");
});
