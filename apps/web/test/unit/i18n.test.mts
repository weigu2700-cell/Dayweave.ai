import assert from "node:assert/strict";
import test from "node:test";
import en from "../../../../packages/workspace/src/lib/i18n/en.json" with { type: "json" };
import zh from "../../../../packages/workspace/src/lib/i18n/zh.json" with { type: "json" };

test("中英文词条与插值参数一致", () => {
  const parameters = (text: string) => text.match(/{{\w+}}/g)?.sort() ?? [];
  const translations = new Map(Object.entries(en));
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());

  for (const [key, source] of Object.entries(zh)) {
    const target = translations.get(key);
    assert.ok(source.trim() && target && target.trim(), key);
    assert.deepEqual(parameters(source), parameters(target), key);
  }
});
