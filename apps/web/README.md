# @dayweave/web

在仓库根目录执行 `bun run dev:web`，访问 [Web 首页](http://localhost:3000)。
App Router 入口在 `src/app/page.tsx`，全局样式从 `src/app/globals.css` 引入 Tailwind CSS。

生产构建使用 `bun run build:web`，随后用 `bun run --filter @dayweave/web start` 启动。
依赖和类型检查约定见[根目录说明](../../README.md)。

## 本机登录

按[服务端说明](../server/README.md#本机邮箱登录)完成迁移并开启本机认证。Web 仅在 `http://localhost:3000` 开放操作，浏览器直连 `http://127.0.0.1:4000/api`。两端仅供本机联调，不要转发端口。

使用成年人的模拟邮箱（如 `alex@example.test`）获取验证码，在服务端临时收件箱中找到对应文件，输入 6 位数字。首次验证成功后建号。服务端在 60 秒内不会重复发码。不要将验证码或凭据放进日志、截图和网址。

只有会话凭据写入当前标签页的 `sessionStorage`。刷新时重新向服务端验证，网络失败可以重试，401 或到期后回到登录页。退出登录会撤销本次会话，关闭标签页不会主动撤销。请用独立浏览器上下文验证两个账号。

在根目录运行 `bun run --filter @dayweave/web test` 检查请求和响应。手工验收时先输入错误验证码，再正确登录，刷新确认身份可恢复。中断服务后刷新应可重试，恢复服务后退出，再刷新应停留在登录页。

退出前清空或禁用标签页存储，服务端返回 204 或 401 后仍应回到登录页。旧会话的退出响应晚于新登录时，新账号应保持登录。
