# Web 测试

按用例依赖的环境选目录。下表命令均在仓库根目录运行。

| 目录 | 适合验证 | 运行方式 |
| --- | --- | --- |
| [unit](unit/) | 纯逻辑、接口契约和工程边界 | `bun run --filter @dayweave/web test` |
| [browser](browser/) | Chrome 中模拟 HTTP 响应，验证交互、错误与请求竞态 | 构建 Web 后，运行 `bun run --filter @dayweave/web test:browser` |
| [stack](stack/) | 浏览器连接真实 NestJS 和临时数据库，验证持久化、权限与多账号协作 | 构建 Web 后，运行 `bun run --filter @dayweave/server test:stack` |
| [desktop](desktop/) | Chrome 与 Electron 双账号同步、冲突详情和设置 | `bun run test:desktop:stack` 单独构建并运行，使用隔离数据库和图形会话 |
| [preview](preview/) | 开发模式下的内存演示页，无需登录或数据库 | 运行 `bun run demo`，在另一个终端运行 `bun run --filter @dayweave/web test:preview` |

`bun run test:e2e` 会构建 Web，再依次运行 browser 和 stack。单独构建用 `bun run build:web`。两组各自使用本机临时端口，桌面联调沿用相同配置，演示页使用 4317。浏览器测试需要 Google Chrome。

全栈测试由服务端创建[测试数据库](../../../docs/development.zh-CN.md#本地验收)中的临时 schema，执行迁移并启动随机端口的 HTTP 服务。验证码写入临时收件箱。结束后关闭应用并清理数据。同一轮用不同的 `.test` 邮箱区分账号，禁止记录验证码、邀请码或会话令牌。

单测以 `.test.mts` 结尾，浏览器用例以 `.spec.ts` 结尾。跨组复用的辅助函数和演示数据放在 [fixtures](fixtures/)，单组专用工具留在对应目录。Playwright 配置集中在本目录，运行产物写入 Web 的 `.next/`。

Web 全栈测试按文件分给两个 Playwright worker，共用 Web 服务。每个 worker 独占 NestJS 实例、数据库连接、临时 schema 和验证码收件箱。模拟请求丢失时用 `stackApi()` 获取当前服务地址。同一用例中的多个账号必须连接同一实例。

## Electron 后台回归

根目录的 `bun run test:desktop` 先执行独立的桌面冒烟检查，再将 browser 和 stack 用例交给同一个 Playwright worker 串行运行。桌面回归需要测试数据库和图形会话。首个失败后停止，避免失败时重复启动桌面进程。

桌面用例通过 [client.ts](fixtures/client.ts) 获取页面，使用 `newPage()` 创建第二个账号，使用 `network(page)` 拦截 HTTP。每个账号在同一个主进程中使用独立内存分区和隐藏窗口。用例结束时销毁窗口，整轮结束时退出进程并移除临时目录。切换账号时使用 `selectPage`，仅 Web 允许将标签页带到前台。

新增两端共用的交互请放在 browser 或 stack，使用 [client.ts](fixtures/client.ts) 导出的 `test`，由 `visit` 和 `address` 分别处理导航和地址断言。复用进程时 Playwright 时钟也会共享，因此每条用例打开首个页面时复位时间。独立的 preview 用例依赖 Next.js 开发模式注入的示例家庭，单独在 Web 运行。
