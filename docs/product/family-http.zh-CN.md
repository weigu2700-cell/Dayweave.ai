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

## 失败处理

错误沿用 `application/problem+json`。凭据缺失或失效返回 401。来源不在白名单或成员权限不足返回 403。家庭不存在和未加入统一返回 404。字段或 ID 格式错误返回 400，正文媒体类型不支持返回 415。
