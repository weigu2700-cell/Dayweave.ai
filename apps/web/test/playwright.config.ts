import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./browser",
  outputDir: "../.next/playwright",
  use: { locale: "zh-CN", baseURL: "http://localhost:3000", channel: "chrome" },
  webServer: {
    cwd: "..",
    command: "bun run next start -H 127.0.0.1 -p 0",
    // Playwright 将命名捕获写入测试进程环境，避免预留端口和启动服务间的竞争。
    wait: { stdout: new RegExp(String.raw`http://127\.0\.0\.1:(?<STACK_WEB_PORT>\d+)\s`) },
  },
});
