import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function validPath(path: string) {
  const file = path.split("/").at(-1) ?? "";

  if (/^features\/[^/]+\/[^/]+$/.test(path)) {
    return file === "index.tsx";
  }

  if (path.startsWith("hooks/") || path.startsWith("lib/http/")) {
    return false;
  }

  const grouped = /^features\/(personal|families)\/components\/([^/]+)/.exec(path);

  if (grouped && !/^[a-z][a-zA-Z0-9]*$/.test(grouped[2] ?? "")) {
    return false;
  }

  if (path.includes("/hooks/")) {
    return /^use[A-Z][a-zA-Z0-9]*\.ts$/.test(file);
  }

  if (file.endsWith(".tsx")) {
    return file === "index.tsx" || /^[A-Z][a-zA-Z0-9]*\.tsx$/.test(file);
  }

  return !file.endsWith(".ts") || /^[a-z][a-zA-Z0-9]*\.ts$/.test(file);
}

function hasEntry(source: string) {
  const file = ts.createSourceFile("index.tsx", source, ts.ScriptTarget.Latest);

  return file.statements.some((node) => {
    if (!ts.canHaveModifiers(node) || !ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      return false;
    }

    if (ts.isFunctionDeclaration(node)) {
      return !!node.body && !!node.name && /^[A-Z]/.test(node.name.text);
    }

    return ts.isVariableStatement(node) && node.declarationList.declarations.some(({ name, initializer }) =>
      ts.isIdentifier(name) && /^[A-Z]/.test(name.text) && initializer
      && (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer) || ts.isCallExpression(initializer)),
    );
  });
}

test("入口要有实现，页面私有组件及 Hook 各归其位", () => {
  assert.ok(hasEntry("export function Board() { return <div />; }"));
  assert.ok(!hasEntry('export { Board } from "./Board";'));
  assert.ok(!hasEntry("export const version = 1;"));
  assert.ok(hasEntry("export const Board = () => <div />;"));
  assert.ok(validPath("features/personal/components/plan/PlanForm.tsx"));
  assert.ok(!validPath("features/personal/components/PlanForm.tsx"));
  assert.ok(!validPath("features/personal/PlanList.tsx"));
  assert.ok(!validPath("features/personal/components/plan/plan-list.tsx"));
  assert.ok(validPath("lib/hooks/useLocalDay.ts"));
  assert.ok(!validPath("hooks/useLocalDay.ts"));
  assert.ok(validPath("lib/api/client.ts"));
  assert.ok(!validPath("lib/http/client.ts"));
  assert.ok(!validPath("features/families/components/TaskBoard/index.tsx"));
  assert.ok(!validPath("lib/hooks/use-local-day.ts"));
});

test("Web 功能目录和组合组件提供可直接阅读的入口", () => {
  const files = new Set(readdirSync("../../packages/workspace/src", { recursive: true, encoding: "utf8" }).map((p) => p.replaceAll("\\", "/")));

  assert.ok(files.has("lib/api/client.ts"));

  for (const path of files) {
    if (path.startsWith("app/")) {
      continue;
    }

    const folder = path.split("/").at(-1) ?? "";
    const group = /^features\/[^/]+\/components\/[a-z][a-zA-Z0-9]*$/.test(path);
    const component = !group && path.includes("/components/") && !folder.includes(".") && folder !== "shared";

    if (component) {
      assert.match(folder, /^[A-Z][a-zA-Z0-9]*$/, path);
    }

    if (/^features\/[^/]+$/.test(path) || component) {
      assert.ok(files.has(path + "/index.tsx"), path);
    }

    if (path.endsWith("/index.tsx")) {
      assert.ok(hasEntry(readFileSync("../../packages/workspace/src/" + path, "utf8")), path);
    }

    if (/\.tsx?$/.test(path)) {
      assert.ok(validPath(path), path);
    }
  }
});
