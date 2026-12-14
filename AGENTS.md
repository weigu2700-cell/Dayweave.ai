# DayWeave.ai 工程约定

## 技术栈与依赖

- 应用代码使用 TypeScript，保持各应用的原生 tsconfig 和严格模式。保留 Web、Mobile 各自的 React、TypeScript、ESLint 版本及 Server 的 Oxlint 配置。移动端依赖遵循 Expo SDK 兼容组合。
- 对外部输入先做运行时校验，再收窄类型。禁止用宽泛的 any、无依据的类型断言、忽略指令或关闭检查来消除错误。
- 使用 Bun Workspaces 管理 apps/* 和 packages/*。从根目录安装依赖，只维护根 bun.lock。依赖变更同时更新所属应用的 package.json 和锁文件，用 bun install --frozen-lockfile 复验。禁止用 --force 解决冲突。
- Node.js 版本以 .node-version 为准，Bun 版本以根 package.json 的 packageManager 为准。不要在 CI 另写一份版本号。
- 优先复用框架和现有依赖。新增依赖须说明实际用途和取舍。出现明确复用需求后再提取共享包，避免预建空模块或引入无需求的基础设施。

## 应用职责

- apps/web 使用 Next.js App Router 和 Tailwind CSS，负责浏览器界面、导航和交互。
- apps/mobile 使用 Expo Router 和 React Native，负责移动端界面、导航和设备交互。
- apps/server 使用 Node.js、NestJS 和 Fastify，统一管理业务规则、权限校验、数据一致性和事务。客户端可以做输入提示，最终校验和业务决策由 Server 执行。
- 应用之间通过明确的 API 契约通信，不跨应用导入内部实现。共享类型或工具经 packages 下的包公开导出。即使依赖被提升，也必须在使用方显式声明。

## 测试、安全与数据

- 行为变更补充对应测试，修复缺陷时增加回归用例。业务规则覆盖正常与异常分支，接口变更用 E2E 验证状态码、响应和权限边界。
- 在根目录运行 bun run check。检查失败应查明原因，不跳过测试、不吞掉错误。区分本地结果、模拟器或设备验证与远程 CI，明确报告未运行项。
- 禁止提交密钥、真实环境配置、用户数据和构建产物。示例配置只用占位值。服务端密钥不得暴露到客户端，日志不得记录令牌、密码或家庭成员的敏感信息。
- 当前无数据库。未来涉及数据库结构变更时，使用版本化迁移，保留已应用的迁移，说明兼容性、数据回填与回滚方案。在隔离环境验证迁移和恢复，未经授权不得操作生产数据。

## 文档与版本控制

- 启动命令、环境、应用边界或功能状态变化时，同步更新 README.md 和 README.zh-CN.md。明确区分已实现能力与路线图，必要时更新 docs/architecture 和 docs/product。
- 业务日志和 Git 提交说明使用中文。修改前检查工作区，保留已有改动。提交前核对暂存区，推送前确认远程仓库和分支。未经用户明确授权不得提交或推送。
