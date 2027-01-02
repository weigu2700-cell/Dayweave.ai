import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

const desktop = process.env.DAYWEAVE_CLIENT === "electron";

// 桌面端合并两个目录，一次启动、串行执行。Web 仍在各自的命令中执行。
export default defineConfig(base, {
  testDir: desktop ? "." : "./stack",
  testMatch: desktop ? ["**/browser/*.spec.ts", "**/stack/*.spec.ts"] : "**/*.spec.ts",
  outputDir: desktop ? "../.next/stack-desktop" : "../.next/stack-web",
  globalTimeout: desktop ? 360_000 : 180_000,
});
