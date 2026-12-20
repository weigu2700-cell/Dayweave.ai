# DayWeave.ai

[English](README.md) · **简体中文**

DayWeave.ai 是一个以 AI 为核心、使用 TypeScript 构建的家庭协作空间，目标是让家人一起管理日程、任务和日常事务。

我们希望家人打开同一个空间，就能看清接下来有哪些安排、每件事由谁负责。

## 当前可用

目前已完成基础工程。Web 和移动端首页只展示项目名称和本地启动状态，均未调用后端。服务端仅提供健康检查接口 `GET /api/health`，成功时返回 HTTP 200 和 `{"status":"ok"}`。

HTTP 错误响应采用 [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457#section-4.2.1) 格式，媒体类型为 `application/problem+json`。例如，访问不存在的路由会返回 HTTP 404 和 `{"type":"about:blank","title":"Not Found","status":404}`。为避免公开原始异常消息，当前省略可选字段 `detail`。

## 产品路线图

以下能力均处于规划阶段，当前版本尚未实现。

- **共享日程** — 在同一份日历里查看家人的安排。
- **协作任务** — 商量好每件事由谁负责，一起跟进完成情况。
- **AI 辅助** — 将日常表达整理成日程或任务建议，交给家人确认。

## 本地启动

已验证的运行环境为 Node.js 26.15.0（[.node-version](.node-version)）和 Bun 1.4.5（[package.json](package.json)）。Bun 管理依赖和脚本，Node.js 运行 API。启动服务端前，先[启动 PostgreSQL](#本地-postgresql) 并[配置 DATABASE_URL](#服务端配置)。

在仓库根目录安装依赖并启动三个应用。

```sh
bun install --frozen-lockfile
bun run dev
```

只开发一个应用时，选用下表中的单独启动命令，避免重复占用端口。

| 应用 | 命令 | 默认地址 |
| --- | --- | --- |
| [Web](apps/web) | `bun run dev:web` | [Web 首页](http://localhost:3000/) |
| [Mobile](apps/mobile) | `bun run dev:mobile` | [Metro 状态](http://localhost:8081/status) |
| [Server](apps/server) | `bun run dev:server` | [API 健康检查](http://localhost:4000/api/health) |

使用兼容 SDK 58 的 Expo Go 打开移动端项目。Metro 状态链接仅用于检查打包服务。若要自动打开已配置好的模拟器，请先停止正在运行的 Metro，再执行 `bun run --filter @dayweave/mobile ios` 或 `bun run --filter @dayweave/mobile android`。

### 服务端配置

将 [apps/server/.env.example](apps/server/.env.example) 复制为 `apps/server/.env`，用经过 URL 编码的 `POSTGRES_DEV_PASSWORD` 替换 `DATABASE_URL` 中的密码占位符。Nest 从进程工作目录读取 `.env`，使用工作区脚本启动时该目录为 `apps/server`。Git 会忽略本地配置文件。

进程环境变量优先于 `.env`，只有缺失的字段才使用默认值。配置非法时，服务端会在监听端口前退出。

| 变量 | 取值范围 | 默认值 |
| --- | --- | --- |
| `DATABASE_URL` | 含主机和数据库名的 `postgres://` 或 `postgresql://` 地址 | 必填 |
| `NODE_ENV` | `development`、`test`、`production` | `development` |
| `PORT` | 仅含十进制数字，整数范围为 1～65535 | `4000` |
| `HOST` | 去掉首尾空白后非空的字符串 | `0.0.0.0` |
| `LOG_LEVEL` | `trace`、`debug`、`info`、`warn`、`error`、`fatal`、`silent` | `info` |
| `CORS_ORIGINS` | 逗号分隔的精确 HTTP(S) 来源，不含路径。显式留空关闭跨域 | 开发环境为 `http://localhost:3000`，其他环境关闭 |

白名单来源可用 GET 和 HEAD，允许 Content-Type 请求头，可读取 X-Request-ID。跨域凭据关闭。仅生产环境发送 HSTS，作用于当前主机。

服务端为每个请求生成独立 UUID，通过 `X-Request-ID` 返回。Fastify 用同一个 `reqId` 记录请求方法、路由模板、状态码和毫秒耗时。请求完成日志使用 `info`，服务端异常使用 `error`。Nest 生命周期日志独立保留。

### 本地 PostgreSQL

首次使用时，在 [infra/postgres](infra/postgres) 中将 `.env.example` 复制为 `.env`，填入两个不同的随机密码并妥善保管。镜像仅在初始化空卷时使用这些密码。

```sh
cd infra/postgres
docker compose up -d --wait
docker compose ps
# 使用完毕后执行 docker compose stop
```

| 实例 | 本地地址 | 数据库名和用户名 |
| --- | --- | --- |
| 开发 | `127.0.0.1:55432` | `dayweave_dev` |
| 测试 | `127.0.0.1:55433` | `dayweave_test` |

两个实例各自使用独立网络和命名卷。停止容器后，两边的数据都会保留。

每个服务进程使用一个 pg 连接池，供 Drizzle 复用。监听端口前执行 `SELECT 1`，失败即退出，应用关闭时释放连接池。`GET /api/health` 仅检查 HTTP 服务是否存活。

Server E2E 和 `bun run check` 需要测试实例。测试忽略外部传入的 `DATABASE_URL`，固定连接上表中的测试地址，从环境变量或 `infra/postgres/.env` 读取 `POSTGRES_TEST_PASSWORD`。CI 仅在 Server 任务中启动临时 PostgreSQL 服务。

### 本地数据库迁移

首个迁移创建内部用户、家庭和家庭成员表。每个家庭最多有一名所有者，所有者必须关联用户。用户昵称和头像地址可选，账号默认启用。停用账号保留资料及成员关系，服务端检查会拒绝其登录资格和家庭访问权限。登录和家庭业务接口尚未开放。

服务端内部的 `FamiliesService.createFamily` 接收可信用户 ID、家庭名称和所有者称呼，家庭名称去除首尾空白后须非空。服务在同一事务内锁定并检查启用账号、创建家庭和所有者，返回家庭 ID 和成员 ID。任一写入失败都会回滚。

`FamiliesService.listMyFamilies` 和 `getFamily` 使用可信用户 ID，仅返回启用账号已加入的家庭。摘要包含家庭 ID、家庭名称及调用者在该家庭的成员 ID、称呼和角色。列表按加入时间倒序排列，同一时间按家庭 ID 升序排列。家庭不存在和无权访问均抛出相同的 404 异常。

内部服务 `FamilyMembersService.listMembers` 允许账号已启用的所有者和普通成员查看本家庭的名单。所有者排在首位，其余成员按加入时间升序排列，时间相同时按成员 ID 升序排列。每条记录仅包含成员 ID、家庭称呼、角色和 `hasAccount`。该标志仅表示是否关联账号，账号停用后仍为 `true`。

仅账号已启用的目标家庭所有者可通过 `FamilyMembersService.addUnlinkedMember` 添加无账号成员。请求体只接受 `displayName`。创建家庭时的所有者称呼和新增成员称呼均须在去除首尾空白后保留 1～50 个字符（按 Unicode 码点计数）。允许同名，每次添加都会创建独立的普通成员，角色为 `member`，`hasAccount` 为 `false`，不创建用户账号。

数据库触发器维护用户和家庭的 `updated_at`。服务启动时不执行迁移。应用已有迁移直接执行第 3 步，修改 `apps/server/src/database/schema/*.ts` 后从第 1 步开始。

1. 在仓库根目录运行 `bun run --filter @dayweave/server db:generate`。
2. 审查 `apps/server/drizzle/` 下的 SQL、快照和迁移记录，与 Schema 一同纳入版本控制。已应用的迁移不得改写或删除。
3. 运行 `bun run --filter @dayweave/server db:migrate`，仅连接上表中的本地开发库。密码必须经过 URL 编码，地址不带查询参数。一次只运行一个迁移进程。

`bun run test:server:e2e` 在临时目录生成夹具，在独立测试 Schema 中验证回滚、重试和重复执行，结束后清理。本项目未提供生产迁移命令。详见[迁移与恢复](apps/server/README.md#迁移与恢复)。

## 仓库结构

| 路径 | 用途及已验证版本 |
| --- | --- |
| [apps/web](apps/web) | Next.js 16.5.1 App Router · React 19.3.1 · Tailwind CSS 4.3.3 · TypeScript 5.9.3 |
| [apps/mobile](apps/mobile) | Expo 58.1.4 · Expo Router 58.1.1 · React Native 0.88.2 · React 19.3.0 · TypeScript 6.0.3 |
| [apps/server](apps/server) | NestJS 12.6.3 · Fastify 5.12.8 · TypeScript 6.0.3 |
| [packages/contracts](packages/contracts) | Server、Web 和 Mobile 共享的 TypeScript 契约 |
| [infra](infra) | 本地 PostgreSQL 开发和测试环境 |
| [docs/architecture](docs/architecture) · [docs/product](docs/product) | 分别预留给架构和产品文档 |

Bun Workspaces 管理 `apps/*` 和 `packages/*`。修改依赖声明后，在根目录执行 `bun install`，只保留一份 [bun.lock](bun.lock)。本项目采用 [hoisted 布局](bunfig.toml)，避免重复安装 Expo 原生模块。各应用独立声明依赖，保留各自的严格 TypeScript 配置。移动端版本跟随 Expo SDK 兼容组合，禁止跨应用直接引用内部实现。

通过 `import type` 从 `@dayweave/contracts` 引入 `FamilyRole`、`FamilySummary`、`FamilyMemberSummary`、`AddUnlinkedMemberRequest` 和 `CreateFamilyResponse`。共享包仅导出类型，数据库类型和输入校验保留在 Server 内部。

## 本地验收

在仓库根目录运行完整检查。先冻结安装依赖，再顺序执行下表中的检查，任一步失败都会停止。Expo Doctor 需要联网。

```sh
bun install --frozen-lockfile
bun run check
```

也可以按需单独运行。

| 检查项 | 根目录命令 |
| --- | --- |
| Lint | `bun run lint` |
| TypeScript | `bun run typecheck` |
| 服务端单元测试与 E2E | `bun run test` |
| Next.js | `bun run build:web` |
| NestJS | `bun run build:server` |
| Expo Doctor | `bun run doctor:mobile` |
| Expo Export (iOS, Android, Web) | `bun run export:mobile` |

仅运行单元测试或 E2E 时，分别使用 `bun run test:server` 或 `bun run test:server:e2e`。

[GitHub Actions 工作流](.github/workflows/ci.yml) 配置了四个并行任务（Quality、Web、Server、Mobile），在推送到 main、向 main 发起或更新 PR 时触发，也支持手动运行。每个任务独立执行冻结安装。远程结果以实际运行记录为准。

DEV-00.1 本地验收时，三个应用的类型检查和 Lint、Web 和 Server 生产构建、服务端单元测试及 E2E 测试均通过。Expo Doctor 通过 20/20 项检查。iOS、Android 和 Web 的 bundle 已导出至 `apps/mobile/dist/`。已在 iOS 模拟器上验证首页，尚未验证 Android 运行效果及真机。

## 许可证

项目尚未选定整体许可证。现有的 [Expo 模板许可声明](apps/mobile/LICENSE) 适用于模板代码。
