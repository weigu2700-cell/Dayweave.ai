import assert from "node:assert/strict";
import test from "node:test";
import { resolveLanguage } from "../src/language.ts";

test("显式语言覆盖系统语言，未知偏好回退到设备或中文", () => {
  assert.equal(resolveLanguage("zh", "en-US"), "zh");
  assert.equal(resolveLanguage("auto", "EN-GB"), "en");
  assert.equal(resolveLanguage(null, "en"), "en");
  assert.equal(resolveLanguage("en", "zh-CN"), "en");
  assert.equal(resolveLanguage("invalid", "fr"), "zh");
});
