# DayWeave Web 入口和组件归属

路由相对 apps/web/src，业务组件和 Hook 相对 packages/workspace/src。Next.js App Router 规定 page.tsx、layout.tsx 等特殊文件。以下业务目录和命名是本项目约定。修改前阅读 apps/web/AGENTS.md 和安装版本的 next/dist/docs/app/getting-started/project-structure.md。

## 先从 URL 找入口

1. 从 app 下对应的 page.tsx 往下看业务组件，往上看各级 layout.tsx。路由组括号不出现在 URL 中。保留服务端和客户端边界，不能为方便导入全页添加 use client。
2. Web 路由与桌面导航从 @dayweave/workspace 导入页面。沿 packages/workspace/src/Pages.tsx 找到 features/<业务>。打开该目录先看 index.tsx 的实际组件、JSX 子树和调用的 Hook。一个业务包含多个独立路由时，次级页面放 pages/ 并以业务名命名。
3. 例：/personal → app/(dashboard)/personal/page.tsx → features/personal/index.tsx → components/goal/GoalBoard/index.tsx → GoalForm.tsx。目标数据沿 hooks/useGoals.ts → api/goals.ts → lib/api/client.ts。
4. 例：/families/[familyId] → features/families/index.tsx → components/workspace/index.tsx 与 components/task/index.tsx → Desk → Composer。家庭成员页由 pages/FamilyMembers.tsx 组装 Workspace 和 features/members。

## 新文件放在哪里

- 保留复数 features。路由文件包含 JSX 时用 page.tsx，组件入口用 index.tsx。路由组不占 URL，不能让 app/page.tsx 和 app/(workspace)/page.tsx 同时映射到 /。
- 多个业务对象共存时，先按对象建小写分组，再按组件归属组织。例如 personal/components/plan、goal、sharing。分组有实际组装组件时直接在组内 index.tsx 实现，如 task 的 TaskBoard 和 workspace 的 Workspace。没有组装职责就不建入口。PlanList/index.tsx 组装自己的 PlanActions.tsx，GoalBoard 与 PlanSummary 共用 GoalMeter 时通过目标组提供可访问的组件。单一职责的小模块不强制套一层分组。
- lib/api/client.ts 是浏览器请求入口。仅当有真实服务端调用时再引入 server.ts，并隔离服务端凭据。公共 Hook 统一放 lib/hooks，功能专用 Hook 保留在 features/<业务>/hooks。
- 功能根只保留真实 index.tsx。禁止创建只有转发导出的入口。保留组件名以便 IDE 查找引用。按实际渲染关系归档，简单叶子用 PascalCase.tsx，拥有私有子件或私有样式时升级为 PascalCase/index.tsx，子件和 index.module.css 就近放置。不要给每个叶子再套目录。
- 同一父组件下复用的控件归最近公共父级。禁止平级组件导入对方私有子件和样式。跨功能组装使用公开入口，必要的具名例外需同步 eslint.config.mjs。共享业务类型归 types.ts，常量归 constants.ts，纯函数用 camelCase.ts，只有实际复用才提到 utils。
- 请求路径、方法与响应校验归 packages/api-client，契约归 packages/contracts，工作区各域 api/ 通过 lib/api/client 绑定宿主。异步状态、竞态和失效处理归 hooks/useXxx.ts。视图只触发领域操作，不拼装 HTTP。保留不同的认证、撤权及冲突语义。
- 跨域公共组件归 src/components，公共 Hook 归 src/lib/hooks，平台能力归 src/lib。共享层禁止依赖业务或路由。跨端契约和 UI 仍走 packages 的公开导出。

## 迁移验收

检查同一路径上的并行业务改动。大小写重命名在 macOS 上经临时路径执行 git mv。同步检查绝对别名、相对路径、样式、测试夹具、预览入口和文档链接。用 git diff HEAD -M 和 git status --short -uall 核查新增、删除与重命名。新增目录规范要补 test/unit/structure.test.mts，修改依赖方向要补 test/unit/boundaries.test.mts 的允许和禁止用例。执行 Web 类型检查、lint、单测和根目录 bun run check。报告真实入口链、未验证范围和并行分支的迁移影响。
