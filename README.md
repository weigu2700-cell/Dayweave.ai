# DayWeave.ai

DEV-00.1 工程初始化。Web 和 Mobile 仅展示各自的启动状态，Server 仅提供健康检查。两个首页的状态不依赖 API。

## 快速启动

初始化和验收使用 Node.js 26.15.0（`.node-version`）和 Bun 1.4.5（根 `package.json` 的 `packageManager`）。在仓库根目录运行以下命令。

```sh
bun install --frozen-lockfile
bun run dev
```

| 应用 | 单独启动 | 入口 | 初始化时的实际版本 |
| --- | --- | --- | --- |
| [Web](apps/web) | `bun run dev:web` | [localhost:3000](http://localhost:3000) | Next.js 16.5.1 · React 19.3.1 · Tailwind CSS 4.3.3 · TypeScript 5.9.3 |
| [Mobile](apps/mobile) | `bun run dev:mobile` | Metro 8081，入口为 `src/app/index.tsx` | Expo 58.1.3 · Expo Router 58.1.0 · React Native 0.88.2 · React 19.3.0 · TypeScript 6.0.3 |
| [Server](apps/server) | `bun run dev:server` | [GET /api/health](http://localhost:4000/api/health) | NestJS 12.6.3 · Fastify 5.12.8 · TypeScript 6.0.3 |

单独启动和整体启动选一种，避免重复占用端口。已运行 Metro 时，可用兼容 SDK 58 的 Expo Go 打开项目。需要自动打开模拟器时，先停止已有 Metro，再从根目录运行 `bun run --filter @dayweave/mobile ios` 或 `bun run --filter @dayweave/mobile android`，本机需有对应平台的模拟器。

## 工程边界

- 根 `package.json` 管理 `apps/*` 和 `packages/*`。依赖变更后在根目录执行 `bun install`，只保留根 `bun.lock`。应用内只使用自己声明的依赖。
- `bunfig.toml` 使用 hoisted 布局，避免同一 Expo 原生模块被安装多次。Web 与 Mobile 分别声明 React 版本，移动端跟随 Expo SDK 兼容组合。
- 三个应用各自维护框架原生的严格 TypeScript 配置。Web 使用 Next.js App Router、Tailwind CSS 和 ESLint，Mobile 使用 Expo Router 和 ESLint，Server 使用 Node.js、Nest Fastify Adapter、Oxlint 和 Vitest。
- 禁止跨应用直接导入内部实现。`packages/` 预留给有实际复用需求的共享包，`infra/` 预留给基础设施，`docs/architecture/` 和 `docs/product/` 分别存放架构和产品文档。

## 本地验收

```sh
bun run typecheck
bun run lint
bun run build:web
bun run build:server
bun run --filter @dayweave/server test
bun run --filter @dayweave/server test:e2e
bunx expo-doctor@1.21.9 apps/mobile
bun run --filter @dayweave/mobile export
```

Expo 导出产物位于 `apps/mobile/dist/`，包含 iOS、Android 和 Web bundle。原生设备运行需另外验证。

启动三个应用后，在另一终端执行以下检查。

```sh
curl -fsS http://localhost:3000/ | grep -o 'DayWeave.ai' | head -1
curl -i http://localhost:4000/api/health  # HTTP 200，{"status":"ok"}
curl -fsS http://localhost:8081/status   # packager-status:running
```
