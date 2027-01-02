import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base, type Page } from "@playwright/test";
import { launchDesktop, openClient } from "./desktop";

export { expect, type Page } from "@playwright/test";
export const desktop = process.env.DAYWEAVE_CLIENT === "electron";
const transports = new WeakMap<Page, Page>();

// 自定义协议无法由 page.route 拦截。只有 HTTP 相关的操作使用出站请求窗口。
export function network(page: Page) {
  return transports.get(page) ?? page;
}

export function address(path: string) {
  return desktop ? "dayweave://app/#" + path : path;
}

export async function visit(page: Page, path: string) {
  if (desktop) {
    // 先离开旧文档，避免散列跳转跳过初始化脚本。
    await page.goto("about:blank");
  }

  await page.goto(address(path));
}

export async function selectPage(page: Page) {
  if (!desktop) {
    await page.bringToFront();
  }
}

type Clients = { newPage: () => Promise<Page> };

const web = base.extend<Clients>({
  newPage: async ({ browser }, provide) => {
    await provide(() => browser.newPage({ locale: "zh-CN" }));
  },
});

type DesktopWorker = { desktopApp: Awaited<ReturnType<typeof launchDesktop>> };

const electron = web.extend<Record<never, never>, DesktopWorker>({
  desktopApp: [async ({}, provide) => {
    const directory = await mkdtemp(join(tmpdir(), "dw-clients-"));

    try {
      const app = await launchDesktop(directory);

      try {
        await provide(app);
      } finally {
        await app.close();
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }, { scope: "worker" }],

  newPage: async ({ desktopApp, locale, timezoneId }, provide) => {
    let first = true;

    try {
      await provide(async () => {
        const { page, relay } = await openClient(desktopApp, locale, timezoneId);

        // 时钟属于整个上下文，每条用例只复位一次，保留同一用例跨账号设置的时间。
        if (first) {
          await page.clock.setSystemTime(Date.now());
          first = false;
        }

        transports.set(page, relay);
        return page;
      });
    } finally {
      // 包括初始化中途失败留下的窗口。禁止带着旧账号或残留拦截规则继续运行。
      const closed = desktopApp.windows().map((page) => page.waitForEvent("close"));

      await desktopApp.evaluate(({ BrowserWindow }) => {
        for (const window of BrowserWindow.getAllWindows()) {
          window.destroy();
        }
      });

      await Promise.all(closed);
    }
  },

  page: async ({ newPage }, provide) => {
    await provide(await newPage());
  },
});

export const test: typeof web = desktop ? electron : web;
