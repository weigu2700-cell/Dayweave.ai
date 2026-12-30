# 本机家庭接口

按[本机邮箱登录说明](../../apps/server/README.md#本机邮箱登录)取得会话凭据。家庭接口随 `LOCAL_AUTH` 显式启用，默认关闭，生产禁止开启。每次请求都需要单个 `Authorization: Bearer <会话凭据>` 请求头。有正文时用 `application/json`。浏览器来源沿用现有白名单。

服务端只从会话取得操作者，按[家庭访问规则](../../README.zh-CN.md)逐次判断权限。正文只接受所列字段。响应禁止缓存，日志不记录家庭内容和凭据。

## 创建和查询

| 请求 | 正文 | 成功结果 |
| --- | --- | --- |
| `POST /api/families` | `name`、`displayName` | 201，返回新家庭的 `familyId` 和本人作为所有者的 `memberId` |
| `GET /api/families` | 无 | 200，返回本人已加入的家庭摘要数组 |
| `GET /api/families/:familyId` | 无 | 200，返回单个家庭摘要 |

摘要包含 `familyId`、`name`、`memberId`、`displayName` 和 `role`。同名家庭可共存，每次创建都会新建记录。请求结果不明时先查询，避免自动重试写入。

## 成员和退出

下表路径以 `/api/families/:familyId/members` 为起点。成员摘要只包含 `memberId`、`displayName`、`role` 和 `hasAccount`。

| 请求 | 正文 | 成功结果 |
| --- | --- | --- |
| GET 成员列表 | 无 | 200，返回成员摘要数组，所有者在首位 |
| POST 添加无账号成员 | `displayName` | 201，仅所有者可操作，返回新成员摘要 |
| `PATCH /:memberId` | `displayName` | 200，返回更新后的成员摘要 |
| `DELETE /:memberId` | 无 | 204，仅所有者可移除普通成员 |
| `POST /:memberId/leave` | 无 | 204，仅普通成员本人可退出 |

成员可以修改自己的称呼，所有者还可为无账号成员改名。退出时使用当前家庭摘要中的本人 `memberId`。退出或移除立即结束该家庭的访问权，其他家庭和会话不变。重新加入后成员 ID 会变化，旧退出请求返回 404。

## 邀请和加入

| 请求 | 正文 | 成功结果 |
| --- | --- | --- |
| `POST /api/families/:familyId/invitations` | 无 | 201，返回邀请摘要和一次可见的 `token` |
| `GET /api/families/:familyId/invitations` | 无 | 200，返回有效邀请摘要数组 |
| `DELETE /api/families/:familyId/invitations/:invitationId` | 无 | 204，撤销有效邀请 |
| `POST /api/family-invitations/accept` | `token`、`displayName` | 201，返回 `familyId` 和本次加入的 `memberId` |

前三项仅限家庭所有者。邀请摘要包含 `invitationId`、`createdAt` 和 `expiresAt`。邀请码有效期为 24 小时，只能成功使用一次。接受邀请时，JSON 正文中的 `token` 为邀请码，Authorization 请求头中仍使用本人会话凭据。两者都不要放进网址、日志或截图。

已有成员重复加入返回 409，失败不消耗邀请。失效邀请返回 404。重新加入需要在上次退出或被移除后创建的新邀请。

### 双账号联调

分别用两个隔离测试邮箱登录。甲创建家庭并发出邀请，乙接受后应能查看成员列表，但创建邀请会返回 403。乙退出后读取该家庭应返回 404。用新邀请重新加入后，再用旧成员 ID 退出，应返回 404，乙仍能查看家庭。结束时分别退出两个账号的会话。

## 失败处理

错误沿用 `application/problem+json`。凭据缺失或失效返回 401。来源不在白名单或成员权限不足返回 403。家庭不存在和未加入统一返回 404。字段或 ID 格式错误返回 400，正文媒体类型不支持返回 415。

## 家庭记事

首版仅限本机联调。启用账号的在户成员都可创建、查看及更新完成状态。退出或被移除后立即失去访问权，已确认的记事留在家庭。内容只在确认前编辑，不开放删除。

以下路径以 `/api/families/:familyId/tasks` 为起点。

| 请求 | 正文 | 成功结果 |
| --- | --- | --- |
| GET | 无 | 200，按创建时间由新到旧，时间相同时按 ID 降序 |
| POST | 仅 `title`、`date` 和 `category` | 201，返回新记事，初始未完成 |
| PATCH /:taskId | 仅 `completed` 布尔值 | 200，返回更新后记事，重复设置同一状态不会翻转 |

每条记事含上述四个字段和 `taskId`。标题去首尾空白后 1 至 100 个 Unicode 码点。日期为本地自然日 YYYY-MM-DD 或 null，不做时区换算。分类为家务、采购、孩子、出游、其他之一。访问其他家庭的记事返回 404。创建请求结果不明时先刷新，不自动重发。

迁移 0005 仅新增空表、外键和索引，无需回填。升级时先迁移再启用接口。回退时先恢复旧服务并保留新表，旧版忽略该表。测试使用独立 Schema 重放全套迁移后清理，不删除共享环境数据。

## 一句话记事

`POST /api/families/:familyId/task-drafts` 只接受 `text`（去首尾空白后 1 至 500 个 Unicode 码点）和 `today`（操作人本地自然日 YYYY-MM-DD）。验证会话与当前成员关系后，服务端把这段文字、日期和固定字段要求发给[本机模型](../../apps/server/README.md#本机记事模型)。不附带家庭名称、成员、记事列表和会话凭据。

成功返回 201，只含 `title`、`date` 和 `category`，约束与创建记事相同。缺少模型、超时、跳转、响应格式错误或超限时返回 503，不回传模型原文。不保存输入与草稿，不自动发布。提交前允许人工修改或放弃，只有另行请求创建记事才会再次检查权限并写入。
