# @dayweave/server

从仓库根目录执行 `bun run dev:server`。Nest 使用 Node.js 和 Fastify，默认监听 4000，可用 `PORT` 覆盖。
`GET /api/health` 返回 HTTP 200 和 `{"status":"ok"}`，仅表示 HTTP 服务可响应。

- `bun run --filter @dayweave/server test` 运行控制器单测。
- `bun run --filter @dayweave/server test:e2e` 使用 Fastify 注入请求，验证路由、状态码与响应体。
- `bun run build:server` 编译到 `apps/server/dist`，随后用 `bun run --filter @dayweave/server start:prod` 启动。

模块按 NodeNext 解析，应用内相对导入使用编译后的 `.js` 扩展名。依赖约定见[根目录说明](../../README.md)。
