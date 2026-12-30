import assert from "node:assert/strict";
import test from "node:test";
import { ESLint } from "eslint";

test("route and feature boundaries apply to aliases and relative imports", async () => {
  const eslint = new ESLint();

  async function rules(filePath: string, code: string) {
    const [result] = await eslint.lintText(code, { filePath });
    return result.messages.map((message) => message.ruleId);
  }

  const restricted = ["import/no-restricted-paths"];
  assert.deepEqual(await rules("src/app/api.ts", "export {};"), ["no-restricted-syntax"]);
  assert.deepEqual(await rules("src/lib/api.ts", 'import "@/app/layout";'), restricted);
  assert.deepEqual(await rules("src/app/tool.mts", "export {};"), ["no-restricted-syntax"]);
  const composer = "src/features/families/desk/capture/composer.tsx";
  assert.deepEqual(await rules(composer, 'import "../editor/task-editor.module.css";'), restricted);
  assert.deepEqual(await rules(composer, 'import "../shared/motion.module.css";'), []);

  const helper = "src/features/families/desk/shared/avatar.tsx";
  assert.deepEqual(await rules(helper, 'import "../capture/composer";'), restricted);

  const memberImport = 'import "@/features/members/permissions";';
  assert.deepEqual(await rules("src/lib/api.mts", memberImport), restricted);
  assert.deepEqual(await rules("src/features/auth/probe.mts", memberImport), restricted);
  const file = "src/features/auth/probe.ts";
  assert.deepEqual(await rules(file, 'import "../members/permissions.ts";'), restricted);
  assert.deepEqual(await rules(file, 'import "@/lib/http/client";'), []);
});
