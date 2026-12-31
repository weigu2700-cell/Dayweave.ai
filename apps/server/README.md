# @dayweave/server

按[本地启动说明](../../docs/development.zh-CN.md#本地启动)启动 PostgreSQL 并配置 `DATABASE_URL` 后，从仓库根目录执行 `bun run dev:server`。Nest 使用 Node.js 和 Fastify，默认监听 4000，可用 `PORT` 覆盖。
`GET /api/health` 返回 HTTP 200 和 `{"status":"ok"}`，仅表示 HTTP 服务可响应。

## 本机邮箱登录

完成[本地迁移](../../docs/development.zh-CN.md#本地数据库迁移)后，在仓库根目录运行 `HOST=127.0.0.1 LOCAL_AUTH=true bun run dev:server`。保持开发库地址为 `127.0.0.1:55432/dayweave_dev`，用户名与库名相同。生产环境、非回环监听地址或不匹配的数据库会拒绝启动该模式。自动化测试使用独立的 `127.0.0.1:55433/dayweave_test`。

1. 向 `POST /api/auth/email/code` 发送 JSON `{"email":"alex@example.test"}`。只接受以 `.test` 结尾的邮箱，格式错误或附带额外字段返回 400。发码成功或仍在 60 秒冷却期都返回 204。
2. 当 `LOG_LEVEL` 为 `info`（默认）、`debug` 或 `trace` 时，启动信息会显示本机临时收件箱目录。打开目录中以小写邮箱命名的文件读取 6 位验证码。每个实例使用独立目录和随机密钥，正常关闭时清理目录。重启后旧码不再有效，冷却期仍按数据库时间计算。
3. 向 `POST /api/auth/email/login` 发送 JSON，字段仅为 `email` 和字符串 `code`。成功返回 200，响应包含 `token` 和 ISO 格式的 `expiresAt`，禁止缓存。无效验证码、停用账号或夹带身份信息统一返回 401。

两个接口都要求 JSON。带有未授权 `Origin` 的请求会在进入业务逻辑前被拒绝，返回 403。表单请求返回 415。本机脚本可不带 `Origin`。

仅供本机联调。不要公开转发端口、共享收件箱或将凭据写入日志。没有 HTTP 取码接口。

### 恢复和退出会话

在上述本机模式下，用登录响应中的 `token` 发送单个 `Authorization: Bearer <token>` 请求头。不要把凭据放在 URL、Cookie 或请求体里。

| 请求 | 成功结果 |
| --- | --- |
| `GET /api/auth/session` | 200，仅返回服务端确认的 `userId` 和原始 `expiresAt`，不续期、不缓存 |
| `DELETE /api/auth/session` | 204，仅撤销当前凭据，其他设备保持登录 |

缺失、重复、无效或已失效的凭据返回 401 和 `WWW-Authenticate: Bearer`。未授权来源返回 403。数据库故障返回 500，客户端应保留凭据并稍后重试。会话只标识账号，家庭权限仍由家庭服务检查。

### 家庭接口

沿用上面的本机开关和 Bearer 凭据。登录后可[创建和查询家庭、管理成员和邀请、参与日期投票、接受邀请或主动退出](../../docs/product/family-http.zh-CN.md)。

### 本机记事模型

仅限以上本机模式。在本机准备离线模型服务，确认它只监听回环地址，不转发到云端，不记录输入。设置 `LOCAL_AI_MODEL` 为模型服务实际加载的名称，按需设置 `LOCAL_AI_PORT`（默认 8080）并重启服务端。不要在此端口配置代理。

[草稿生成](../../docs/product/family-http.zh-CN.md#一句话记事)只请求 `http://127.0.0.1:<端口>/v1/chat/completions`，不启用流式输出，要求单条消息的内容是 JSON。超时 12 秒，响应最多 64 KiB。未配置模型时，手动记事仍可使用。

## 目录职责

- `src/` 根目录保留生产入口 `main.ts`、应用初始化 `bootstrap.ts`、根模块 `app.module.ts` 和只在本机开关启用时注册的 `local-http.module.ts`。
- `src/config/` 存放环境变量校验规则和推导出的配置类型。
- `src/database/` 提供 Drizzle 实例，管理 pg 连接池的启动检查和关闭。
- `src/common/` 存放跨模块通用逻辑，例如 `filters/` 下的全局 HTTP 异常过滤器。
- `src/modules/` 按功能组织模块，例如 `health/` 包含健康检查模块、控制器和单元测试。
- `src/modules/families/` 按 `core`、`members`、`invitations`、`tasks`、`drafts`、`notes`、`polls` 聚合控制器与服务。`families-http.module.ts` 注册家庭路由，`families.module.ts` 提供内部能力。`persistence` 中的 `FamilyUnitOfWork` 让事务内的仓储使用同一连接。
- `src/modules/auth/` 的 `EmailLoginService` 接受服务端密钥和投递函数，测试为每个用例创建独立收件箱。`signIn({ email, code })` 在同一事务内消费验证码、创建或复用启用账号并签发会话，提交后只返回 `{ token, expiresAt }`。账号或会话写入失败会回滚，输错验证码仍记次数。本机登录使用隔离收件箱，未连接真实邮件服务。发码写入后才投递，投递异常会向上传递，60 秒重发限制仍然生效。
- `src/modules/sessions/` 为内部登录流程签发和恢复会话。恢复只返回用户 ID 和到期时间，家庭访问仍由家庭服务逐次判断。
- 单元测试与对应源码放在一起，端到端测试放在 `test/`。

## 验证与构建

- `bun run --filter @dayweave/server test` 运行配置与控制器单测。
- `bun run --filter @dayweave/server test:e2e` 验证启动、健康检查、错误响应及隔离 PostgreSQL 中的家庭业务与契约。
- `bun run build:server` 编译到 `apps/server/dist`，随后用 `bun run --filter @dayweave/server start:prod` 启动。

模块按 NodeNext 解析，应用内相对导入使用编译后的 `.js` 扩展名。依赖约定见[开发指南](../../docs/development.zh-CN.md#仓库结构)。

## 迁移与恢复

- [本地迁移命令](../../docs/development.zh-CN.md#本地数据库迁移)使用 Drizzle Kit 生成版本化文件，执行时使用独立的 pg 连接，在同一个会话中核实数据库和用户并运行 Drizzle Migrator。开发入口仅允许 `NODE_ENV=development` 或未设置该变量。
- 测试固定使用 `127.0.0.1:55433/dayweave_test`，按用例创建随机 Schema，表和迁移历史均在其中。仅清理本次创建的对象。测试夹具不进入正式迁移目录。
- 遇到错误立即停止。检查目标库、SQL 和迁移历史。事务内的待执行 SQL 与对应历史记录会一起回滚，预先创建的元数据表可能保留。确认状态后重试，已应用的版本用新迁移修正。
- `0001_remove_family_member` 增加可空的 `removed_at`，已有成员保持有效，无需回填。仅有效成员受家庭与账号联合唯一索引约束。先应用迁移并更新所有读写服务，再启用移除功能。产生移除记录后，旧代码会误授访问权限，旧唯一约束也可能与历史记录冲突。恢复时保留移除状态，用兼容该字段的版本和后续迁移修复。
- `0002_family_invitations` 仅新增邀请表及其约束和索引，无需回填。先应用迁移，再启用邀请服务。应用回退时保留邀请表和迁移历史，避免丢失撤销记录。
- `0003_account_sessions` 新增会话表、账号索引和停用触发器，无需回填。先迁移再启用会话服务。停用与会话撤销在同一事务中执行，触发器沿用迁移时的 Schema 搜索路径。回退应用时保留表、触发器和迁移历史，防止旧凭据在账号重新启用后恢复。
- `0004_email_verification` 增加可空且唯一的 `users.email` 和 `email_codes` 表。已有账号不回填、不按昵称合并。先迁移再启用服务，回退应用时保留邮箱映射和验证码状态。不得在生产环境使用测试收件箱或测试密钥。
- 不使用 `drizzle-kit push`。非事务 DDL、破坏性操作及生产发布须另行审批，先在隔离环境验证备份恢复、数据回填与兼容性，生产使用独立凭据。

### 个人计划

仅在本机登录开关开启时注册。使用 Bearer 会话，账号取自登录态，不接受客户端指定所有者。个人计划不属于家庭，家庭所有者也没有额外权限。

- `GET /api/personal-plans` 返回本人计划，按创建时间倒序。响应不包含账号标识。
- `POST /api/personal-plans` 接受客户端 UUID `planId`、去除首尾空白后 1–100 字符的 `title`、可空自然日 `date` 和可空分钟 `time`。无日期不能指定时间。返回 201。同一账号同一 ID 同内容重试返回当前记录，不同内容返回 409。
- `GET /api/personal-plans/trash` 只返回本人删除未满 30 天的记录，每条附数据库计算的剩余毫秒数 `remainingMs`。普通列表排除回收站。创建重试核对原始内容，不覆盖后续编辑，已删除记录重试返回 409。
- `PATCH /api/personal-plans/:planId` 必须携带整数 `version`，另传 `completed`、`trashed` 或完整的 `title/date/time` 三者之一。成功后版本递增。无会话返回 401，参数错误返回 400，他人或不可见的计划返回 404，版本冲突返回 409。状态变更保留原有计划内容。

**升级与回退**　停写后依次应用 0020、0021，再同步升级服务端和 Web，刷新旧标签页。迁移将旧记录的创建快照初始化为当时内容，版本为 1。升级失败可在迁移事务内回滚。开始写入后不可直接切回 0019 服务端，它不识别回收状态。保留数据和迁移记录，停写并使用兼容新表结构及权限过滤的修订版恢复服务。

### 个人计划定向分享

- `GET /api/plan-shares` 在同一数据库快照返回可选的同户账号成员 `people`、本人的活动计划及当前授权 `plans`、收到的只读投影 `received`。接收内容只含家庭名、分享人在该家庭的称呼、分享模式及获准字段，不含原件 ID、版本或账号标识。
- `PATCH /api/plan-shares` 以本人计划的 `planId`、`version` 和本次家庭身份 `senderId`、`recipientId` 设置单人授权。`scope` 为 `{mode:"busy"}`、`{mode:"details",title,schedule,completed}`（三个布尔值至少一项为真）或撤回用的 `null`。成功返回版本递增后的本人计划。401 无会话，400 输入或忙闲时间无效，404 计划或成员不可用，409 版本冲突。
- 先应用 0021 再升级应用。新表初始为空，无需回填。迁移事务可回滚。启用分享后如需回退，先停写，保留表并关闭分享接口，恢复前核对历史撤权。旧版不会处理删除或清空时间引起的撤权，不可直接切回旧版继续写入。

### 个人目标

本地联调启用后，`GET/POST /api/personal-goals` 读取或创建本人目标，`PATCH /api/personal-goals/:goalId` 用版本号更新累计分钟数。身份只来自会话。创建标识在本人范围内防重，重复请求不覆盖最新进度。跨账号写入返回 404，旧版本返回 409。
先应用新增表迁移 0022 再启动新服务。迁移失败会事务回滚。发布后回退时先停写，回退 Web 与服务端，保留目标表和迁移记录，不删除用户数据。

## 家庭记事结束时间

家庭记事支持同日结束时间 `endTime`（HH:mm）。设置时须有日期和开始时间，结束须严格晚于开始。单次编辑、改期及每周批量改期均以 `null` 清除结束时间。省略时保留旧值，若起点变更与旧结束时间冲突则返回 409，批量操作全部不写入。未设置结束时间的响应省略该字段。个人计划和生成草稿不变。

停写后应用 `0023_task_end_time`，同步升级服务端和 Web 并刷新旧标签页。新列可空，历史时点不回填。迁移失败可事务回滚。已有时段写入后，停止写入，保留新列、约束与迁移历史，使用兼容该字段的修订版恢复，避免旧版改期破坏区间或旧客户端拒绝新字段。
