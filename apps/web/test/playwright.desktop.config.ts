import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig(base, {
  testDir: "./desktop",
  outputDir: "../.next/playwright-desktop",
  workers: 1,
  timeout: 60_000,
  globalTimeout: 90_000,
  use: { locale: "zh-CN", channel: "chrome", actionTimeout: 10_000, trace: "off" },
});
