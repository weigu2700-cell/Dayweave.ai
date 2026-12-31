---
name: dayweave-engineering
description: 在 DayWeave 设计、实现、重构或审查 Web、Expo、NestJS、共享包及工程脚本时，检查 Web 页面入口、组件命名、目录归属，定位可复用实现和现成依赖，防止重复造轮子。仅改文案时无需使用。
---

# DayWeave 工程复用

按仓库 AGENTS.md 和现有阶段技能执行。审查任务保持只读。先看当前分支和实际文件，计划中的库不能当作已安装能力。

## Web 入口和目录

涉及 apps/web 的页面、组件、Hook 或文件迁移时，先按 [Web 目录规范](references/web-layout.md) 从路由找到业务入口，确认父子关系和数据来源。新组件不能平铺在功能根目录。

## 写代码之前

从用户行为追到入口、调用方、测试和失败分支。用业务名及同义操作搜索，例如：

    rg -n 'fetch\(|request\(|ApiError|onExpired' apps/web/src
    rg -n 'safeParse|PipeTransform|SessionGuard|withMember' apps/server/src
    rg -n 'localDay|shiftDay|ConfirmAction' packages apps
    rg -n 'dependencies|peerDependencies|exports' apps/*/package.json packages/*/package.json

查 [文件分类表](../feature-development/references/file-ownership.md) 和 [真实回归](../../../docs/engineering/lessons-learned.md)。检查包的公开导出、消费方声明和匹配版本的官方文档或源码。锁文件中的传递依赖不能直接使用。

- 已有入口满足需求就直接调用。行为差异很小时扩展入口并保留旧调用的回归。
- 有多个独立使用方且生命周期、失败语义相同，才提取最小公共能力。只在一处使用的业务规则就近放置。
- 遇到缓存、表单、日期、弹层等成熟能力，比较平台 API、已有包及候选库的覆盖范围、默认行为、平台兼容性与维护代价。新生产依赖按既有流程批准，更新所属清单和根锁文件，冻结安装验证。
- 仍需自研时指出现成方案缺失的具体行为，并给出能证明差异的测试。避免平行客户端、万能 Hook、通用 CRUD 基类和无调用方的工具集合。

## 按改动选取检查项

- Web 请求沿 features 内的 API 到 lib/api/client。先查共享 Zod 契约，区分 204、格式异常、超时和主动取消。禁止自动重放未确认的写入。业务提交标识和版本检查跟随功能。
- 登录失败、会话过期、家庭撤权、负责人不存在分别处理。测试旧令牌迟到的 401、成员离组后重入、旧读取晚于写入。阻止回填与终止网络请求有不同后果，不能丢失必要的撤权信号。
- 缓存按身份和业务范围隔离，退出和切换时证明旧数据不可见。不得在键、日志或错误文本中暴露令牌或家庭内容。
- 表单先查现有字段和 Schema。弹层先查 packages/ui 和 Base UI，验证 Esc、回焦和中英文。自然日、当地时间和绝对时间分别处理，检查负时区、跨月及夏令时。
- Server 优先复用 Guard、Pipe、装饰器、异常过滤器和 Fastify 日志钩子。不要改变拒绝顺序及资源隐藏语义。家庭授权与行锁留在事务内，查询始终保留用户或家庭边界。
- 跨端契约从 packages/contracts 公开入口导入。平台相关 UI 和存储适配留在所属平台，不能让共享契约依赖应用、DOM 或 ORM。

## 审查和验证

对照完整 diff 和新增文件，逐项指出复用入口、可以删除的重复实现、刻意保留的差异和测试证据。分析新增抽象是否真的减少了调用方职责。能用已有 lint 或边界测试拦截的重复问题，补一个违规例和一个合法例。按 [测试验收](../testing-validation/SKILL.md) 跑适用检查，明确未验证范围。
