# DayWeave.ai 开发指南

[产品首页](../README.zh-CN.md) · [English](development.md) · [本地启动](#本地启动) · [仓库结构](#仓库结构) · [本地验收](#本地验收)

## 项目进展

| 模块           | 当前能力                                                                                                                                                                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web 与移动端   | [Web](../apps/web/README.md) 可在本机登录、创建及切换家庭、共享便签、分类记事、预览和撤销最近一次编辑、调整日期和时间、指定负责人、勾选子清单、生成可编辑的本机草稿、预览本机改期及转交建议、管理成员和邀请、加入及退出家庭。移动端提供离线示例日程和语言、主题切换，不读写真实家庭。           |
| HTTP API       | 默认仅开放健康检查 `GET /api/health`。可显式启用[本机邮箱登录与会话鉴权](../apps/server/README.md#本机邮箱登录)，登录后可[创建和查询家庭、管理成员和邀请、接受邀请、主动退出、读写共享便签以及创建、查看和勾选家庭记事](./product/family-http.zh-CN.md)。 |
| 本机 AI        | 配置[本机模型](../apps/server/README.md#本机记事模型)后，家庭成员可通过接口生成带标题、分类、日期、可选钟点和子清单的草稿。Web 在本地匹配明确指定的唯一负责人。生成不写入记事。                                                                           |
| 邮箱登录       | 服务端在同一事务中使用 6 位验证码、创建或复用账号，并签发 7 天会话。当前仅连接隔离测试收件箱，未接入真实邮件或移动端登录。                                                                                                                                |
| 账号会话       | 服务端可在内部签发、恢复和退出独立的 7 天会话。                                                                                                                                                                                                           |
| 服务端内部逻辑 | 服务端在同一事务中创建家庭和所有者记录。启用的账号可以查询自己已加入的家庭及成员名单，修改自己的家庭称呼。普通成员可主动退出家庭。所有者还可以添加无账号成员并修改其称呼，也可以移除普通成员。                                                            |
| 数据与契约     | PostgreSQL 存储用户、会话、家庭、成员关系、邀请、共享便签和家庭记事。改期与转交须核对记事版本。Server 使用共享 Zod Schema 校验家庭请求，Web 和 Mobile 可按需引入推导出的类型。                                                                            |

## 本地启动

> 体验家庭协作时，请先完成下方的数据库配置与迁移，再按[本机邮箱登录](../apps/server/README.md#本机邮箱登录)启动服务端，另开终端运行 `bun run dev:web`，按 [Web 登录说明](../apps/web/README.md#本机登录)获取测试验证码。

使用 Node.js [26.15.0](../.node-version) 和 Bun [1.4.5](../package.json)。Bun 管理工作区和脚本，Node.js 运行服务端。以下命令均从仓库根目录执行。

```sh
bun install --frozen-lockfile
```

**只预览客户端**时，运行 `bun run dev:web` 或 `bun run dev:mobile` 即可，无需 PostgreSQL。启动完整环境需要安装 Docker 和 Compose，再依次完成以下步骤。

### 1. 配置本地环境

首次使用时创建两份配置文件。已有文件会保留。

```sh
cp -n infra/postgres/.env.example infra/postgres/.env
cp -n apps/server/.env.example apps/server/.env
```

- 在 `infra/postgres/.env` 中，为 `POSTGRES_DEV_PASSWORD` 和 `POSTGRES_TEST_PASSWORD` 设置不同的随机密码。PostgreSQL 只在初始化空数据卷时使用这些值。
- 在 `apps/server/.env` 中，用经过 URL 编码的开发库密码替换 `DATABASE_URL` 里的 `REPLACE_WITH_ENCODED_PASSWORD`。请妥善保管这两份文件。

### 2. 启动 PostgreSQL 并执行迁移

```sh
docker compose -f infra/postgres/compose.yaml up -d --wait
bun run --filter @dayweave/server db:migrate
```

迁移命令仅连接本地开发库。每次有待应用的迁移时执行一次。服务端启动时仅检查数据库连接，不会自动执行迁移。

### 3. 启动应用

运行 `bun run dev` 同时启动三个应用，或从下表选择一个单独启动。

| 应用   | 命令                 | 本地地址                                                      |
| ------ | -------------------- | ------------------------------------------------------------- |
| Web    | `bun run dev:web`    | [localhost:3000](http://localhost:3000/)                      |
| 移动端 | `bun run dev:mobile` | [Metro 状态页（8081）](http://localhost:8081/status)          |
| 服务端 | `bun run dev:server` | [localhost:4000/api/health](http://localhost:4000/api/health) |

在另一个终端运行 `curl -i http://localhost:4000/api/health`。预期返回 HTTP 200 和 `{"status":"ok"}`。该接口仅检查 HTTP 服务是否可响应。

使用兼容 SDK 58 的 Expo Go 打开移动端应用。Metro 链接只检查打包服务。若要启动已配置好的模拟器，先停止 Metro，再运行 `bun run --filter @dayweave/mobile ios` 或 `bun run --filter @dayweave/mobile android`。

## 仓库结构

| 目录                                        | 职责                                                                                                |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [apps/web](../apps/web)                     | 使用 Next.js App Router、React 和 Tailwind CSS 构建浏览器界面                                       |
| [apps/desktop](../apps/desktop) | Electron 窗口、本地导航与固定服务代理 |
| [apps/mobile](../apps/mobile)               | 使用 React Native 和 Expo Router 构建移动端界面与导航                                               |
| [apps/server](../apps/server)               | 基于 NestJS 和 Fastify 处理输入校验、权限控制和 Drizzle 事务                                        |
| [packages/contracts](../packages/contracts) | 家庭请求与响应的 Schema 和推导类型，以及用户、家庭、成员和邀请各自的 ID 类型                        |
| [packages/workspace](../packages/workspace/README.md) | Web 与 Electron 共用的业务页面、会话逻辑和样式。[多端重构计划](engineering/shared-architecture-plan.zh-CN.md) |
| [packages/core](../packages/core) | 纯日期和日程冲突计算 |
| [packages/api-client](../packages/api-client) | 各端可注入传输的 API 函数及响应校验 |
| [packages/design-tokens](../packages/design-tokens) | 语义颜色和生成的主题样式 |
| [packages/i18n](../packages/i18n) | 中英资源、语言回退与自然日格式 |
| [packages/ui](../packages/ui)               | Web 与 Expo 共享品牌和分类配色。按平台从 `@dayweave/ui/web/*` 或 `@dayweave/ui/native/*` 引入组件。 |
| [infra/postgres](../infra/postgres)         | 分别提供开发和测试用的 PostgreSQL 实例                                                              |

各应用独立声明依赖，保留各自的严格 TypeScript 配置。只需要类型时，通过 `import type` 从 `@dayweave/contracts` 引入。服务端负责请求校验和权限判断，数据库模型仅在服务端使用。修改依赖后，在根目录运行 `bun install`，只更新一份 [bun.lock](../bun.lock)。

## 本地验收

完成环境配置后运行 `bun run check`，任一步失败都会停止。服务端 E2E 测试固定连接上表中的测试实例，从环境变量或 `infra/postgres/.env` 读取 `POSTGRES_TEST_PASSWORD`，忽略外部传入的 `DATABASE_URL`。Expo Doctor 需要联网。

`bun run test` 运行 Web 单测、服务端单测和接口测试，再运行 `bun run test:e2e`。后者构建 Web，依次执行模拟接口的浏览器回归和连接真实 NestJS、PostgreSQL 的[全栈测试](../apps/web/README.md#浏览器回归)。本机需要 Google Chrome。Playwright 自动读取本轮 Next.js 实例的本机临时端口。

| 检查项           | 单独执行的命令                                    |
| ---------------- | ------------------------------------------------- |
| 静态检查         | `bun run lint` · `bun run typecheck`              |
| 服务端测试       | `bun run test:server` · `bun run test:server:e2e` |
| 生产构建         | `bun run build:web` · `bun run build:server`      |
| 移动端诊断与导出 | `bun run doctor:mobile` · `bun run export:mobile` |

`bun run lint` 包含全仓 TypeScript 风格检查，也可单独运行 `bun run lint:style`。给 `if` 和 `else` 分支加大括号。带块的函数、方法、带块回调的调用和独立控制块与相邻语句之间留一行空行。块内首尾不留空行，`else`、`catch` 和 `finally` 与前一个右大括号同行。

[GitHub Actions](../.github/workflows/ci.yml) 在向 `main` 提交 PR、推送到 `main` 或手动触发时并行执行 Quality、Web、Server 和 Mobile 四项任务。Server 任务使用临时 PostgreSQL 实例。

## 服务端参考

[服务端开发指南](../apps/server/README.md) 介绍了模块结构、构建和迁移恢复流程。

[邮箱验证](./product/email-verification.zh-CN.md) 使用去除首尾空白并转成小写的邮箱。验证码 5 分钟有效，60 秒内不重发，连续输错 5 次失效。验证码成功使用后不能重放，停用账号不能登录。

[SessionsService](../apps/server/src/modules/sessions/sessions.service.ts) 仅为已验证身份的启用账号签发凭据，数据库只存凭据摘要和会话元数据。退出只撤销当前会话，停用账号会撤销该账号的全部会话。重新启用后需重新登录。[业务边界](./product/account-sessions.zh-CN.md)

<details>
<summary>家庭访问规则</summary>

[FamiliesService](../apps/server/src/modules/families/core/families.service.ts) 接收可信用户 ID。账号停用后保留资料和成员关系，但失去家庭访问权限。

- `createFamily` 要求家庭名称和所有者称呼去除首尾空白后均非空。服务锁定并检查启用账号，创建家庭和所有者记录，返回两者的 ID。任一写入失败都会回滚。每个家庭最多有一名所有者，且必须关联用户。
- `listMyFamilies` 返回家庭 ID、家庭名称及调用者在该家庭的成员 ID、称呼和角色。列表按加入时间倒序排列，同一时间按家庭 ID 升序排列。
- `getFamily` 对家庭不存在和调用者未加入该家庭两种情况抛出相同的 404 异常。

账号已启用的所有者和普通成员都可通过 [FamilyMembersService.listMembers](../apps/server/src/modules/families/members/family-members.service.ts) 查看本家庭的成员名单。所有者排在首位，其余成员按加入时间升序排列，时间相同时按成员 ID 升序排列。

每条 `FamilyMemberSummary` 仅包含成员 ID（`memberId`）、家庭称呼（`displayName`）、角色（`role`）和账号关联标志（`hasAccount`）。只要成员仍关联账号，即使账号已停用，`hasAccount` 也为 `true`。

只有账号已启用的家庭所有者可通过 `FamilyMembersService.addUnlinkedMember` 为本家庭添加无账号成员。请求体只接受 `displayName`。允许同名，每次调用都会创建一条独立的成员记录，角色为 `member`，`hasAccount` 为 `false`，不创建用户账号。

账号已启用的成员可通过 `FamilyMembersService.updateDisplayName` 修改自己在本家庭的称呼，所有者还可修改无账号成员的称呼。其他已关联账号的成员只能自行修改，账号停用后也不能由他人代改。请求只接受 `displayName`，不影响账号昵称或其他家庭的称呼。

去除首尾空白后，家庭名称须保留 1～100 个 Unicode 码点，成员称呼（含所有者）须保留 1～50 个。[共用校验规则](../packages/contracts/src/families.ts) 对两类字段均拒绝 NUL 字符和孤立代理项。

仅账号已启用的所有者可通过 `FamilyMembersService.removeMember` 移除本家庭的普通成员，包括无账号成员和账号已停用的成员。事务提交后，该成员不再出现在名单中，也失去本家庭的访问权限。账号及其他家庭不受影响。重复移除和成员不存在均返回 404。

账号已启用的普通成员可通过内部方法 `FamilyMembersService.leaveFamily` 退出本人所在的家庭。所有者不能直接退出。退出后即失去该家庭的访问权限，其他家庭不受影响。重复退出、使用他人的成员 ID 或已失效的成员 ID 均返回 404。

主动退出和被移除均保留原成员 ID、账号关联、称呼和加入时间供历史记录引用。重新加入会创建新的成员 ID。

仅账号启用的家庭所有者可以通过内部服务 `FamilyInvitationsService` 创建邀请、查询本家庭的有效邀请和撤销邀请。邀请有效期为 24 小时，明文凭据仅在创建时返回，数据库只保存凭据的 SHA-256 摘要。列表只返回邀请 ID、创建和到期时间。跨家庭、已撤销、已使用或已过期的邀请在撤销时统一返回 404。

启用的账号可调用内部方法 `FamilyInvitationsService.acceptInvitation`，提交 `token` 和 `displayName`，成功后获得 `familyId` 和 `memberId`。邀请者必须仍是账号启用的本家庭所有者。称呼沿用现有校验规则，同名的无账号成员保持独立。每份邀请只能成功使用一次，加入者成为普通成员。已有成员重复加入返回 409。重新加入时，只能使用最近一次退出或被移除后创建的邀请。无效邀请统一返回 404，加入失败不消耗邀请。

</details>

### 服务端配置

进程环境变量优先于 `apps/server/.env` 中的值。配置项见[示例文件](../apps/server/.env.example)。配置非法时，服务端会在监听端口前退出。

| 变量           | 取值范围                                                                                      | 默认值                                           |
| -------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `DATABASE_URL` | 含主机和数据库名的 `postgres://` 或 `postgresql://` 地址                                      | 必填                                             |
| `NODE_ENV`     | `development`、`test`、`production`                                                           | `development`                                    |
| `PORT`         | 1～65535 之间的十进制整数                                                                     | `4000`                                           |
| `HOST`         | 去除首尾空白后非空的主机地址                                                                  | `0.0.0.0`                                        |
| `LOG_LEVEL`    | `trace`、`debug`、`info`、`warn`、`error`、`fatal`、`silent`                                  | `info`                                           |
| `LOCAL_AUTH`   | 仅在 `127.0.0.1` 和对应本机开发或测试库启用隔离收件箱、邮箱、会话和家庭接口，生产环境禁止开启 | `false`                                          |
| `CORS_ORIGINS` | 逗号分隔的精确 HTTP(S) 来源，不含路径。显式留空关闭跨域                                       | 开发环境为 `http://localhost:3000`，其他环境关闭 |

<details>
<summary>HTTP 错误、请求追踪与跨域访问</summary>

错误响应采用 [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457) 格式，媒体类型为 `application/problem+json`。访问未知路由返回 HTTP 404 和 `{"type":"about:blank","title":"Not Found","status":404}`，不暴露原始异常消息。

服务端为每个请求生成独立 UUID。用响应头 `X-Request-ID` 匹配 Fastify 日志中的 `reqId`，即可定位请求方法、路由模板、状态码和耗时。

请求完成时只写一条 JSON 日志。2xx 和 3xx 用 `info`，4xx 用 `warn`，5xx 用 `error`。框架消息和本机收件箱路径（`info`）也受 `LOG_LEVEL` 控制。启动失败以 `fatal` 记录脱敏后的原因分类。

白名单内的来源可以发起 GET 和 HEAD 请求，携带 `Content-Type` 请求头，并读取响应头 `X-Request-ID`。开启本机认证后，同一白名单可对两个邮箱接口发送带 `Content-Type` 的 POST。会话接口允许白名单来源使用带 `Authorization` 的 GET、HEAD 和 DELETE。家庭接口按[接口表](./product/family-http.zh-CN.md)放行对应方法及 `Authorization` 和 `Content-Type` 请求头，读取时也可使用 HEAD。浏览器自动携带的跨域凭据保持关闭。仅生产环境发送 HSTS，作用于当前主机。

</details>

### 本地 PostgreSQL

| 实例 | 地址              | 数据库名和用户名 |
| ---- | ----------------- | ---------------- |
| 开发 | `127.0.0.1:55432` | `dayweave_dev`   |
| 测试 | `127.0.0.1:55433` | `dayweave_test`  |

两个实例各自使用独立网络和命名卷。运行 `docker compose -f infra/postgres/compose.yaml stop` 可停止两个实例并保留数据。

### 本地数据库迁移

修改 [Schema](../apps/server/src/database/schema) 后，运行 `bun run --filter @dayweave/server db:generate`。一并审查 [SQL、快照和迁移记录](../apps/server/drizzle)，与 Schema 一同纳入版本控制。已应用的迁移不得改写或删除。

运行 `bun run --filter @dayweave/server db:migrate` 应用迁移。连接地址、数据库名和用户名须与上表的开发实例完全一致，URL 不带查询参数。`NODE_ENV` 须为 `development` 或未设置。一次只运行一个迁移进程。失败时参阅[迁移与恢复](../apps/server/README.md#迁移与恢复)。

## 许可证

项目尚未选定整体许可证。[Expo 模板许可声明](../apps/mobile/LICENSE) 适用于模板代码。

## 共享包与双端验收

从根目录运行 `bun run test:packages` 和 `bun run lint:boundaries`。调整设计变量后执行 `bun run --filter @dayweave/design-tokens generate`，同时提交生成的 CSS。详见[开发示例](../packages/workspace/README.md)。

图形环境下运行 `bun run --filter @dayweave/desktop test` 检查 Electron 窗口和协议。具备 Chrome 和隔离测试数据库后，另运行 `bun run test:desktop:stack` 验证真实双向同步。此命令会重建 Web 与 Electron，请勿与使用同一构建目录的任务并发。
