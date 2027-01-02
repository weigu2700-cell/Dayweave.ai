# DayWeave.ai 工程约定

## 技术栈与依赖

- 应用代码使用 TypeScript，保持各应用的原生 tsconfig 和严格模式。保留 Web、Mobile 各自的 React、TypeScript、ESLint 版本及 Server 的 Oxlint 配置。移动端依赖遵循 Expo SDK 兼容组合。
- 对外部输入先做运行时校验，再收窄类型。禁止用宽泛的 any、无依据的类型断言、忽略指令或关闭检查来消除错误。
- 使用 Bun Workspaces 管理 apps/* 和 packages/*。从根目录安装依赖，只维护根 bun.lock。依赖变更同时更新所属应用的 package.json 和锁文件，用 bun install --frozen-lockfile 复验。禁止用 --force 解决冲突。
- Node.js 版本以 .node-version 为准，Bun 版本以根 package.json 的 packageManager 为准。不要在 CI 另写一份版本号。
- 优先复用框架和现有依赖。新增依赖须说明实际用途和取舍。出现明确复用需求后再提取共享包，避免预建空模块或引入无需求的基础设施。

## 应用职责

- apps/web 负责 Next.js 路由和浏览器适配，apps/desktop 负责 Electron 窗口、本地导航和协议限制。两端从 @dayweave/workspace 公开入口加载同一套业务页面。
- 业务组件和页面状态放在 packages/workspace/src/features；基础控件分 ui/web 和 ui/native。共享计算放 core，传输契约放 contracts，接口函数放 api-client，设计变量放 design-tokens，双语词表放 i18n。遵循[共享包边界](docs/engineering/shared-architecture-plan.zh-CN.md)，通过 bun run lint:boundaries 核验。
- apps/mobile 使用 Expo Router 和 React Native，负责移动端界面、导航和设备交互。
- apps/server 使用 Node.js、NestJS 和 Fastify，统一管理业务规则、权限校验、数据一致性和事务。客户端可以做输入提示，最终校验和业务决策由 Server 执行。
- 应用之间通过明确的 API 契约通信，不跨应用导入内部实现。共享类型或工具经 packages 下的包公开导出。即使依赖被提升，也必须在使用方显式声明。

## 测试、安全与数据

- 行为变更补充对应测试，修复缺陷时增加回归用例。业务规则覆盖正常与异常分支，接口变更用 E2E 验证状态码、响应和权限边界。
- 在根目录运行 bun run check。检查失败应查明原因，不跳过测试、不吞掉错误。区分本地结果、模拟器或设备验证与远程 CI，明确报告未运行项。
- 禁止提交密钥、真实环境配置、用户数据和构建产物。示例配置只用占位值。服务端密钥不得暴露到客户端，日志不得记录令牌、密码或家庭成员的敏感信息。
- 当前使用 PostgreSQL 和 Drizzle ORM。涉及数据库结构变更时，使用版本化迁移，保留已应用的迁移，说明兼容性、数据回填与回滚方案。在隔离环境验证迁移和恢复，未经授权不得操作生产数据。

## 文档与版本控制

- 启动命令、环境、应用边界或功能状态变化时，同步更新 README.md 和 README.zh-CN.md。明确区分已实现能力与路线图，必要时更新 docs/architecture 和 docs/product。
- 业务日志和 Git 提交说明使用中文。修改前检查工作区，保留已有改动。提交前核对暂存区，推送前确认远程仓库和分支。本地提交按下述风险等级执行。所有等级的推送、创建远程 PR、合并 PR、删除分支及修改远程仓库设置均须负责人最终验收并明确授权相应操作。

## AI 研发工作流 v0.3

按 [AI 研发工作流](docs/engineering/ai-workflow.md) 选择适用阶段，读取对应的 `.agents/skills/<name>/SKILL.md`。即使 Skill 未自动触发也要遵守审批要求。已确认且未变化的事项不重复询问。

按[风险分级](docs/engineering/ai-workflow.md#风险分级)判断实际影响。仅 L1 低风险工程任务可在批准范围内自主实现、自审、测试，通过后在独立任务分支本地提交，无需逐次申请。L2 业务开发和 L3 高风险变更须完成需求确认、设计审批、独立审查、负责人最终验收及明确的本地提交授权。必要测试失败、业务规则未定义、修改超出范围或风险无法确认时，停止自主交付。

开发前按 [git-delivery 的分支管理](.agents/skills/git-delivery/SKILL.md#分支管理) 从已验收的 `main` 创建短期任务分支，通过 PR 合并。设计、开发、审查和交付均遵守 [feature-development 的变更预算](.agents/skills/feature-development/SKILL.md#变更预算diff-budget)。

- `requirements-analysis` 分析新业务和业务规则变更。需求与业务地图未经确认不得开始业务编码。业务不明确时主动提问，不猜测权限、状态、默认行为或数据生命周期。
- [`dayweave-engineering`](.agents/skills/dayweave-engineering/SKILL.md) 在设计、开发和代码审查时检查公共入口、现成依赖和业务差异，避免重复实现。
- `architecture-design` 在需求与业务地图确认后提出最小技术方案，获批后才写业务代码。基础设施和重大重构也须先确认方案。新增生产依赖和重大设计变化先确认。
- `feature-development` 在批准范围内实施最小、简洁、便于人工审查的变更。优先使用常用稳定 API，必要的陌生 API 先核实。不增加无实际风险依据的防御、无用途的抽象、重复校验或范围外重构。不得为减少代码省略安全边界、正确性约束和必要测试。遇到未定义的业务规则时暂停受影响的实现并提问。
- `code-review` 在实现后审查实际 diff，L1 可自审，L2/L3 须独立只读审查，检查可删代码、需求一致性及关键风险。
- `testing-validation` 按验收条件执行适用测试并报告证据。必要检查失败时停止交付，不得将未验证项报告为通过。
- `git-delivery` 复核交付范围、审批和测试结果，按上文的授权要求操作，保护已有修改。
- `engineering-learning` 处理非显然或重复问题。先定位根因、修复并验证，再评估回归测试和确定性约束。将有复用价值的真实经验合并到[工程经验库](docs/engineering/lessons-learned.md)，避免重复记录。修改 Skill、工作流或全局规范前须由负责人复核批准，不擅自改变审批节点或安全约束。
