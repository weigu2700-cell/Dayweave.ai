import assert from "node:assert/strict";
import test from "node:test";
import { ESLint } from "eslint";

test("route and feature boundaries apply to aliases and relative imports", async () => {
  const eslint = new ESLint();

  async function rules(filePath: string, code: string) {
    const [result] = await eslint.lintText(code, { filePath });
    return result.messages.map((message) => message.ruleId);
  }

  const api = "src/features/personal/api.ts";
  assert.deepEqual(await rules(api, 'fetch("/api");'), ["no-restricted-globals"]);
  assert.deepEqual(await rules(api, 'window.fetch("/api");'), ["no-restricted-properties"]);
  assert.deepEqual(await rules(api, 'globalThis.fetch("/api");'), ["no-restricted-properties"]);
  assert.deepEqual(await rules(api, 'import { request } from "@/lib/http/client"; request("plans");'), []);
  assert.deepEqual(await rules("src/lib/http/client.ts", 'fetch("/api");'), []);

  const restricted = ["import/no-restricted-paths"];
  assert.deepEqual(await rules("src/app/api.ts", "export {};"), ["no-restricted-syntax"]);
  assert.deepEqual(await rules("src/lib/api.ts", 'import "@/app/layout";'), restricted);
  assert.deepEqual(await rules("src/app/tool.mts", "export {};"), ["no-restricted-syntax"]);
  const composer = "src/features/families/desk/capture/composer.tsx";
  assert.deepEqual(await rules(composer, 'import "../editor/task-editor.module.css";'), restricted);
  assert.deepEqual(await rules(composer, 'import "../shared/motion.module.css";'), []);

  const poll = "src/features/families/desk/polls/poll-card.tsx";
  assert.deepEqual(await rules(poll, 'import "../editor/task-editor.module.css";'), restricted);
  assert.deepEqual(await rules(poll, 'import "../shared/motion.module.css";'), []);

  const helper = "src/features/families/desk/shared/avatar.tsx";
  assert.deepEqual(await rules(helper, 'import "../capture/composer";'), restricted);

  const types = "src/features/families/desk/types.ts";
  assert.deepEqual(await rules(types, 'export type { Seed } from "./capture/composer";'), restricted);
  assert.deepEqual(await rules(types, 'export type { FamilyTask } from "@dayweave/contracts";'), []);
  const hook = "src/features/families/hooks/use-task-board.ts";
  assert.deepEqual(await rules(hook, 'export type { FamilyPanel } from "../workspace/workspace";'), restricted);
  assert.deepEqual(await rules(hook, 'import "../desk/desk";'), restricted);
  assert.deepEqual(await rules(hook, 'import "../pages/family-overview";'), restricted);
  assert.deepEqual(await rules(hook, 'import "../navigation/family-menu";'), restricted);
  assert.deepEqual(await rules(hook, 'import "@/features/families/navigation/family-navigation";'), restricted);
  assert.deepEqual(await rules(hook, 'import "../navigation/pending-completion";'), []);
  assert.deepEqual(await rules(hook, 'import "../api/tasks";'), []);

  const memberImport = 'import "@/features/members/permissions";';
  assert.deepEqual(await rules("src/lib/api.mts", memberImport), restricted);
  assert.deepEqual(await rules("src/features/auth/probe.mts", memberImport), restricted);
  const file = "src/features/auth/probe.ts";
  assert.deepEqual(await rules(file, 'import "../members/permissions.ts";'), restricted);
  assert.deepEqual(await rules(file, 'import "@/lib/http/client";'), []);
});
