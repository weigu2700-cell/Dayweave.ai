import { defineConfig } from "@playwright/test";

const desktop = process.env.DAYWEAVE_CLIENT === "electron";

export default defineConfig({
  testDir: "./browser",
  workers: desktop ? 1 : undefined,
  maxFailures: desktop ? 1 : 0,
  outputDir: desktop ? "../.next/electron-browser" : "../.next/playwright",
  use: { locale: "zh-CN", baseURL: "http://localhost:3000", channel: "chrome" },
  webServer: desktop ? undefined : {
    cwd: "..",
    command: "bun run next start -H 127.0.0.1 -p 0",
    // Playwright 将命名捕获写入测试进程环境，避免预留端口和启动服务间的竞争。
    wait: { stdout: new RegExp(String.raw`http://127\.0\.0\.1:(?<STACK_WEB_PORT>\d+)\s`) },
  },
});
