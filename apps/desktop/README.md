# DayWeave 桌面端

在仓库根目录按项目要求安装 Node.js 和 Bun，执行 `bun install --frozen-lockfile`。

- `bun run dev:desktop` 单独启动 Electron 和 Vite，开发服务器仅监听 127.0.0.1:5173。根目录 `bun run dev` 不启动桌面窗口。
- `bun run build:desktop` 输出到 apps/desktop/out。用 `bun run --filter @dayweave/desktop preview` 预览。构建产物不含安装包。
- `bun run --filter @dayweave/desktop test` 重新构建并用 Playwright 检查真实窗口与 Node.js 隔离，需要图形桌面。

首次启动或测试需下载对应平台的 Electron 二进制。electron-vite 负责主进程构建和 React 热更新。当前没有原生接口需求，未配置 preload，构建时相应提示属预期。

从 `src/main/index.ts` 查看窗口生命周期，从 `src/renderer/index.html` → `src/renderer/src/main.tsx` → `App.tsx` 查看界面。页面复用 @dayweave/ui，尚未接入登录和业务数据。
