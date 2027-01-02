import assert from "node:assert/strict";
import test from "node:test";
import { checkBoundaries } from "./check-boundaries.mts";

function check(file: string, source: string) {
  return checkBoundaries([[file, source]]).join("\n");
}

test("服务端和 Native 均拒绝跨平台入口", () => {
  assert.match(check("apps/server/src/api.ts", 'export * from "@dayweave/ui";'), /非法依赖方向/);
  assert.match(check("apps/mobile/src/home.tsx", 'import("@dayweave/ui/web/brand")'), /禁止原生端/);
  assert.match(check("packages/ui/src/native/icon.tsx", 'import "../web/brand";'), /禁止原生端/);
  assert.match(check("packages/workspace/src/page.tsx", 'require("electron");'), /平台适配器/);
});

test("即使允许依赖目标包，也不得用相对路径、别名或私有子路径绕过公开入口", () => {
  const file = "apps/web/src/page.tsx";
  assert.match(check(file, 'import "../../../packages/workspace/src/Pages";'), /跨包/);
  assert.match(check(file, 'import "@/features/auth";'), /跨包/);
  assert.match(check(file, 'import type { Task } from "@dayweave/contracts/src/tasks";'), /未公开入口/);
  assert.equal(check(file, 'import "@dayweave/workspace"; import "./header";'), "");
  assert.equal(check("apps/mobile/src/page.tsx", 'import "@dayweave/ui/native/brand";'), "");
});

test("识别跨包循环并列出完整路径", () => {
  const errors = checkBoundaries([
    ["packages/ui/src/index.ts", 'import "@dayweave/contracts";'],
    ["packages/contracts/src/test.ts", 'import "@dayweave/ui";'],
  ]);
  assert.ok(errors.includes("循环依赖 ui → contracts → ui"));
});

test("共享入口和纯计算不得间接引入平台实现", () => {
  assert.match(check("packages/workspace/src/page.tsx", 'import "@/../../ui/src/web/brand";'), /跨包/);
  assert.match(check("packages/ui/src/index.ts", 'import "./web/brand";'), /禁止原生端/);
  assert.match(check("packages/ui/src/web/brand.tsx", 'import "../native/brand";'), /禁止依赖 Native/);
  assert.match(check("packages/core/src/days.ts", 'import "react-dom";'), /平台框架/);
});
