import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./browser",
  outputDir: "../.next/playwright",
  use: { locale: "zh-CN", baseURL: "http://localhost:3000", channel: "chrome" },
  webServer: {
    cwd: "..",
    command: "bun run next start -H 127.0.0.1 -p 4300",
    url: "http://127.0.0.1:4300/login",
    reuseExistingServer: false,
  },
});
