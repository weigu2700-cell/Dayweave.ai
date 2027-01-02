import { _electron, type ElectronApplication } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { access } from "node:fs/promises";
import { resolve } from "node:path";

export async function launchDesktop(directory: string) {
  const env: Record<string, string> = {};

  for (const key of ["PATH", "HOME", "TMPDIR", "LANG", "TZ", "DISPLAY", "XAUTHORITY", "XDG_RUNTIME_DIR"]) {
    const value = process.env[key];

    if (value) {
      env[key] = value;
    }
  }

  const entry = resolve("../desktop/out/test/main/hidden.js");
  await access(entry);
  return _electron.launch({
    chromiumSandbox: true,
    args: [entry, "--user-data-dir=" + directory, "--lang=zh-CN"],
    env,
  });
}

// 两个窗口都在创建时隐藏。测试仅在渲染器内合成输入，不切换系统前台窗口。
export async function openClient(app: ElectronApplication, locale = "zh-CN", timezone?: string) {
  const opened = app.waitForEvent("window");

  await app.evaluate(async ({ app, BrowserWindow }, partition) => {
    await app.whenReady();
    const relay = new BrowserWindow({
      show: false,
      focusable: false,
      skipTaskbar: true,
      webPreferences: { sandbox: true, backgroundThrottling: false, partition },
    });
    await relay.loadURL("about:blank");
  }, randomUUID());

  const relay = await opened;
  await relay.route("**/*", (route) => route.abort());
  await relay.route("http://localhost:3000/", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
  await relay.goto("http://localhost:3000/");
  const target = await app.browserWindow(relay);
  const created = app.waitForEvent("window");

  try {
    await app.evaluate(({ app }, window) => app.emit("dayweave:test-open", window), target);
  } finally {
    await target.dispose();
  }

  const page = await created;
  const cdp = await app.context().newCDPSession(page);
  await cdp.send("Emulation.setLocaleOverride", { locale: locale.replace("-", "_") });

  if (timezone) {
    await cdp.send("Emulation.setTimezoneOverride", { timezoneId: timezone });
  }

  await page.addInitScript((language) => {
    Object.defineProperty(navigator, "language", { get: () => language });
    Object.defineProperty(navigator, "languages", { get: () => [language] });
  }, locale);

  return { page, relay };
}
