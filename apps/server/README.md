# @dayweave/server

按[本地启动说明](../../README.zh-CN.md#本地启动)启动 PostgreSQL 并配置 `DATABASE_URL` 后，从仓库根目录执行 `bun run dev:server`。Nest 使用 Node.js 和 Fastify，默认监听 4000，可用 `PORT` 覆盖。
`GET /api/health` 返回 HTTP 200 和 `{"status":"ok"}`，仅表示 HTTP 服务可响应。

## 目录职责

- `src/` 根目录保留生产入口 `main.ts`、应用初始化 `bootstrap.ts` 和根模块 `app.module.ts`。
- `src/config/` 存放环境变量校验规则和推导出的配置类型。
- `src/database/` 提供 Drizzle 实例，管理 pg 连接池的启动检查和关闭。
- `src/common/` 存放跨模块通用逻辑，例如 `filters/` 下的全局 HTTP 异常过滤器。
- `src/modules/` 按功能组织模块，例如 `health/` 包含健康检查模块、控制器和单元测试。
- 单元测试与对应源码放在一起，端到端测试放在 `test/`。

## 验证与构建

- `bun run --filter @dayweave/server test` 运行配置与控制器单测。
- `bun run --filter @dayweave/server test:e2e` 验证启动行为、健康检查及错误响应契约。
- `bun run build:server` 编译到 `apps/server/dist`，随后用 `bun run --filter @dayweave/server start:prod` 启动。

模块按 NodeNext 解析，应用内相对导入使用编译后的 `.js` 扩展名。依赖约定见[根目录说明](../../README.md)。
