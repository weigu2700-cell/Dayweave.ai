# 外部 PR 审查清单

维护者使用此清单记录外部贡献的验收证据。沿用[项目审批流程](ai-workflow.md)。正式明确项目许可与贡献授权前，先征集反馈和设计讨论，暂缓合并外部代码。

## 开放前及权限变更后

- [ ] 核对仓库写权限、Actions 的 fork 审批、默认令牌权限、环境密钥、部署角色及 GitHub Apps。外部贡献通过 fork 提交，无需写权限。确认外部 PR 无法获得生产凭据、签名权限或部署身份。
- [ ] 核实 main 必须通过 PR 和四项检查，禁止强推与删除。单人维护期不强制第二人投票，负责人逐项验收。[CODEOWNERS](../../.github/CODEOWNERS) 在目标分支生效后向有写权限的负责人请求审查，本身不阻止合并。[GitHub 代码所有者说明](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)
- [ ] 首次接收合规的外部 PR 时，检查运行记录中的令牌权限和执行环境，核对审查请求与合并条件。仅记录设置和结果，禁止打印密钥或完整环境变量。

## 每次批准运行前

- [ ] 对照最新提交检查完整差异，优先看工作流、依赖和锁文件、安装与测试脚本、构建配置。新提交后重新核对。批准运行只允许执行检查。
- [ ] 对照 [CI](../../.github/workflows/ci.yml) 核实 PR 使用 `pull_request`、`contents: read`、GitHub 托管运行器、`persist-credentials: false`、固定版本摘要和冻结安装。Server 只接临时测试库。当前文件未引用生产密钥或部署步骤，平台侧授权需单独核实。
- [ ] 不在带写令牌或敏感凭据的任务里执行外部代码、脚本或 PR 产物。复现时用无生产访问权的临时环境和虚构数据。发现敏感内容立即暂停，按[安全报告指南](../../SECURITY.md)私下处理。[GitHub 工作流安全说明](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target)

## 合并前

- [ ] 记录 PR、最新提交 SHA、测试环境、运行链接及未验证项。检查变更是否削弱测试或泄露家庭数据。涉及认证、家庭权限或 AI 时复核拒绝路径和数据访问范围。
- [ ] 核实本地适用验证、远程 Quality、Web、Server、Mobile 均通过，检查对应当前版本，审查意见已处理。失败或权限不明时暂停合并。
- [ ] 记录负责人最终验收与合并授权。发布另行审批，从可信主线重新构建，不直接使用外部 PR 产物。
