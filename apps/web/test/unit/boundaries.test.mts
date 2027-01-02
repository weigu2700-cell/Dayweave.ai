import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { ESLint } from "eslint";

test("route and feature boundaries apply to aliases and relative imports", async () => {
  const web = new ESLint();
  const shared = new ESLint({
    cwd: resolve("../../packages/workspace"),
    overrideConfigFile: resolve("eslint.config.mjs"),
  });

  async function rules(filePath: string, code: string) {
    const eslint = filePath.startsWith("src/app/") ? web : shared;
    const [result] = await eslint.lintText(code, { filePath });
    return result.messages.map((message) => message.ruleId);
  }

  const api = "src/features/personal/api/plans.ts";
  assert.deepEqual(await rules(api, 'fetch("/api");'), ["no-restricted-globals"]);
  assert.deepEqual(await rules(api, 'window.fetch("/api");'), ["no-restricted-properties"]);
  assert.deepEqual(await rules(api, 'globalThis.fetch("/api");'), ["no-restricted-properties"]);
  assert.deepEqual(await rules(api, 'import { request } from "@/lib/api/client"; request("plans");'), []);
  assert.deepEqual(await rules("src/lib/api/client.ts", 'fetch("/api");'), []);

  const restricted = ["import/no-restricted-paths"];
  assert.deepEqual(await rules("src/app/api.ts", "export {};"), ["no-restricted-syntax"]);
  assert.deepEqual(await rules("src/lib/api.ts", 'import "../../../../apps/web/src/app/layout";'), restricted);
  assert.deepEqual(await rules("src/app/tool.mts", "export {};"), ["no-restricted-syntax"]);
  const personal = "src/features/personal";
  const entry = `${personal}/index.tsx`;
  const form = `${personal}/components/plan/PlanForm.tsx`;
  const state = `${personal}/hooks/usePlans.ts`;
  const route = "src/app/(dashboard)/personal/page.tsx";
  assert.deepEqual(await rules(route, 'import "@/features/personal";'), []);
  assert.deepEqual(await rules(route, 'import "@/features/personal/components/plan/PlanList";'), restricted);
  assert.deepEqual(await rules(api, 'import "../hooks/usePlans";'), restricted);
  assert.deepEqual(await rules(state, 'import "../api/plans";'), []);
  assert.deepEqual(await rules(state, 'import "../components/plan/PlanForm";'), restricted);
  assert.deepEqual(await rules(`${personal}/utils/planViews.ts`, 'import "../api/plans";'), restricted);
  assert.deepEqual(await rules(entry, 'import "./components/goal/GoalBoard";'), []);
  assert.deepEqual(await rules(entry, 'import "./components/goal/GoalBoard/GoalForm";'), restricted);
  assert.deepEqual(await rules(form, 'import "../goal/GoalBoard/GoalForm";'), restricted);
  assert.deepEqual(await rules(form, 'import "../../index";'), restricted);
  const list = `${personal}/components/plan/PlanList/index.tsx`;
  assert.deepEqual(await rules(list, 'import "./PlanActions";'), []);
  assert.deepEqual(await rules(list, 'import "../../goal/GoalBoard/GoalForm";'), restricted);
  assert.deepEqual(await rules(entry, 'import "./components/plan/PlanList/PlanActions";'), restricted);

  assert.deepEqual(await rules(form, 'import "./PlanList/PlanActions";'), restricted);
  assert.deepEqual(await rules(form, 'import "../sharing/SharePanel";'), restricted);
  const summary = `${personal}/components/plan/PlanSummary.tsx`;
  assert.deepEqual(await rules(summary, 'import "../goal/GoalMeter";'), []);
  const inbox = `${personal}/components/sharing/SharedInbox.tsx`;
  assert.deepEqual(await rules(inbox, 'import "./SharedViewCard";'), []);
  assert.deepEqual(await rules(inbox, 'import "@/features/personal/components/goal/GoalMeter";'), restricted);

  const task = "src/features/families/components/task/index.tsx";
  assert.deepEqual(await rules(task, 'export type { FamilyPanel } from "../workspace";'), []);
  assert.deepEqual(await rules(task, 'import "../workspace/FamilyMenu";'), restricted);
  const workspace = "src/features/families/components/workspace/index.tsx";
  assert.deepEqual(await rules(workspace, 'import "./FamilyMenu";'), []);
  assert.deepEqual(await rules(workspace, 'import "../task";'), restricted);

  const composer = "src/features/families/components/task/Desk/Composer/index.tsx";
  assert.deepEqual(await rules(composer, 'import "../TaskEditor/index.module.css";'), restricted);
  assert.deepEqual(await rules(composer, 'import "../shared/motion.module.css";'), []);

  const poll = "src/features/families/components/task/Desk/PollBoard/PollCard.tsx";
  assert.deepEqual(await rules(poll, 'import "../TaskEditor/index.module.css";'), restricted);
  assert.deepEqual(await rules(poll, 'import "../shared/motion.module.css";'), []);

  const helper = "src/features/families/components/task/Desk/shared/Avatar.tsx";
  assert.deepEqual(await rules(helper, 'import "../Composer";'), restricted);

  const types = "src/features/families/components/task/Desk/types.ts";
  assert.deepEqual(await rules(types, 'export type { Seed } from "./Composer";'), restricted);
  assert.deepEqual(await rules(types, 'export type { FamilyTask } from "@dayweave/contracts";'), []);
  const hook = "src/features/families/hooks/useTaskBoard.ts";
  assert.deepEqual(await rules(hook, 'export type { FamilyPanel } from "../components/workspace";'), restricted);
  assert.deepEqual(await rules(hook, 'import "../components/task";'), restricted);
  assert.deepEqual(await rules(hook, 'import "../index";'), restricted);
  assert.deepEqual(await rules(hook, 'import "../components/workspace/FamilyMenu";'), restricted);
  assert.deepEqual(await rules(hook, 'import "@/features/families/components/workspace/FamilyNavigation";'), restricted);
  assert.deepEqual(await rules(hook, 'import "./usePendingCompletion";'), []);
  assert.deepEqual(await rules(hook, 'import "../api/tasks";'), []);

  const family = "src/features/families/pages/FamilyMembers.tsx";
  assert.deepEqual(await rules(family, 'import "@/features/members";'), []);
  assert.deepEqual(await rules(family, 'import "@/features/invitations";'), []);
  assert.deepEqual(await rules(family, 'import "@/features/invitations/components/InvitationList";'), restricted);
  assert.deepEqual(await rules(family, 'import "@/features/members/utils/permissions";'), restricted);

  const memberImport = 'import "@/features/members/utils/permissions";';
  assert.deepEqual(await rules("src/lib/api.mts", memberImport), restricted);
  assert.deepEqual(await rules("src/features/auth/probe.mts", memberImport), restricted);
  const file = "src/features/auth/probe.ts";
  assert.deepEqual(await rules(file, 'import "../members/utils/permissions.ts";'), restricted);
  assert.deepEqual(await rules(file, 'import "@/lib/api/client";'), []);
});
