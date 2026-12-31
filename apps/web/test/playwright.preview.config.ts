import { defineConfig } from "@playwright/test";

// 演示页仅在开发模式提供。独立输出目录，避免覆盖登录全栈用例的失败证据。
export default defineConfig({
  testDir: "./preview",
  outputDir: "../.next/playwright-preview",
  use: { locale: "zh-CN", channel: "chrome", baseURL: "http://127.0.0.1:4317" },
  workers: 1,
});
