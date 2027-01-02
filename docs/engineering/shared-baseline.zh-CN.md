# 多端重构验收基线

对应[重构计划](shared-architecture-plan.zh-CN.md) ENG-01.1。实施前主线为 `f7c6be6`，本机 Web 的 SessionRoot 与 navigation 有既存格式调整。以下为基线快照，不代表后续版本的测试结果。

| 消费方 | 已使用入口 | 需要清理或保护的边界 |
| --- | --- | --- |
| Web、Electron | workspace 根入口与 styles.css，使用 ui/web | 应用仍通过 @/ 访问路由、语言及账号组件，01.2 改公开入口。平台导航由 01.3 检查 |
| Expo | ui/native/brand | 保留 Native 入口，不加载 Web 样式和 DOM 组件 |
| Server | contracts 根与各业务子路径 | 02 保留日期校验行为。认证、数据授权、事务始终留在服务端 |
| workspace | contracts、ui 和注入的导航 | 03 迁移传输前保留固定来源；05 整理页面状态；06 抽语言资源 |
| ui | 根入口含品牌、分类、成员显示逻辑，依赖 contracts 类型 | 04 共享设计值，保持 Web/Native 分开渲染 |
| contracts | auth、days、tasks、task-overlap、draft-assignee 等子路径 | 02 拆纯运算，保留旧导入兼容性，避免 core 回指契约 |

## 实测与测试归属

- 本轮迁移前重新运行 `bun run build:web` 成功，`bun run --filter @dayweave/web test` 44 项通过，`bun run --filter @dayweave/desktop test` 构建成功且 1 个真实窗口测试通过。窗口测试模拟主进程出站 HTTP。
- [主线 CI](https://github.com/weigu2700-cell/Dayweave.ai/actions/runs/53277953581) 包括 Quality、Web、Server、Mobile。此前同批本机验证为服务端单测 38、数据库测试 192、浏览器 54、全栈 34、预览 8。预览和 Electron 窗口测试不在基线四项 CI 内。
- 根 lint 负责代码风格和各应用检查；Web 的 ESLint 同时检查 workspace。根 typecheck 原来只显式列出 contracts 与 ui。01.3 按工作区发现包脚本，应用仍负责宿主适配检查。
- Web test/unit 中的 calendar-day、task-overlap 用例随纯规则迁移，契约解析用例留在消费端直至独立归属明确。http、api、i18n 在相应包提取时迁移。test/browser、test/preview、test/stack 保留应用场景；服务端数据库套件保持隔离。
- 应用测试中存在直接按相对路径读取共享源码与文件结构的用例。生产边界检查先覆盖 src，后续随各包迁移消除测试私有引用；结构断言仍需直接读取目录。交接时列明迁出的用例，比较行为覆盖，避免跨套件重复计数。
