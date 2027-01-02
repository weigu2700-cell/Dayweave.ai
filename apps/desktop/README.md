# DayWeave 桌面端

在仓库根目录按项目要求安装 Node.js 和 Bun，执行 `bun install --frozen-lockfile`。

- `bun run dev:desktop` 单独启动 Electron 和 Vite，开发服务器仅监听 127.0.0.1:5173。根目录 `bun run dev` 不启动桌面窗口。
- `bun run build:desktop` 输出到 apps/desktop/out。用 `bun run --filter @dayweave/desktop preview` 预览。构建产物不含安装包。
- `bun run --filter @dayweave/desktop test` 重新构建并用 Playwright 检查真实窗口与 Node.js 隔离，需要图形桌面。

首次启动或测试需下载对应平台的 Electron 二进制。electron-vite 负责主进程构建和 React 热更新。当前没有原生接口需求，未配置 preload，构建时相应提示属预期。

从 `src/main/index.ts` 查看窗口生命周期，从 `src/renderer/index.html` → `src/renderer/src/main.tsx` → `App.tsx` 查看界面。业务页面、会话、设置和样式统一由[共享工作区](../../packages/workspace/README.md)提供。

使用本机服务前按 Web 相同流程启动数据库和后端。无需启动 Next.js。生产窗口从 dayweave://app/ 加载构建资源，开发窗口使用固定的 127.0.0.1:5173。两者均通过主进程将 API 请求转到 127.0.0.1:4000，不读取 Web 浏览器的登录凭据。桌面测试使用独立用户目录，模拟出站 HTTP 响应。

测试构建使用 [hidden.ts](test/hidden.ts)，入口为 `out/test/main/hidden.js`。测试窗口从创建时即隐藏、不可聚焦，macOS 使用不显示 Dock 图标的辅助应用模式。窗口若意外显示或获得系统焦点，测试进程会立即退出。测试入口不会回退到日常开发或预览入口。根目录 `bun run test:desktop` 会在独立冒烟检查后执行[共享业务回归](../web/test/README.md#electron-后台回归)。
