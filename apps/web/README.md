# @dayweave/web

在仓库根目录执行 `bun run dev:web`，访问 [Web 首页](http://localhost:3000)。
App Router 入口在 `src/app/page.tsx`，全局样式从 `src/app/globals.css` 引入 Tailwind CSS。

生产构建使用 `bun run build:web`，随后用 `bun run --filter @dayweave/web start` 启动。
依赖和类型检查约定见[根目录说明](../../README.md)。
