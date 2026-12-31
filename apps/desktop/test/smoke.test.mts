import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { _electron } from "playwright";

test("桌面窗口从本地启动，页面无 Node.js 权限", async (t) => {
  const profile = mkdtempSync(join(tmpdir(), "dw-desktop-"));
  const app = await _electron.launch({ args: [".", "--user-data-dir=" + profile] });

  t.after(async () => {
    await app.close();
    rmSync(profile, { recursive: true, force: true });
  });

  const page = await app.firstWindow({ timeout: 10000 });
  assert.equal(await page.locator("h1").innerText({ timeout: 5000 }), "DayWeave.ai");
  assert.equal(new URL(page.url()).protocol, "file:");
  assert.equal(await page.evaluate(() => "require" in window || "process" in window), false);
});
