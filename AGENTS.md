# DayWeave 工程约定

- 使用 Bun Workspaces；依赖从仓库根目录安装，保持唯一 bun.lock。
- Web、Mobile、Server 保持各自框架原生 TypeScript 配置和独立依赖边界。
- Server 使用 Node.js 与 Fastify；不跨应用直接引用内部实现。
- 业务日志、提交说明使用中文；未经授权不提交或推送。
