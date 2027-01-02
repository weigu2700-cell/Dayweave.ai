# DayWeave 共享工作区

Web 和 Electron 都从 `@dayweave/workspace` 加载业务界面，从 `@dayweave/workspace/styles.css` 加载主题和全局样式。两个窗口分别维护登录会话，账号偏好通过后端同步。

## 新增功能

1. 已有页面加功能时，在 `src/features/<业务>/` 内新增组件、Hook 和请求，在该业务入口挂载。两个客户端直接使用同一实现。跨业务组件放在 `src/components`，不依赖业务的基础控件放在 `packages/ui/src/web`。
2. 同步更新 `src/lib/i18n/zh.json` 和 `en.json`。样式使用主题变量、Tailwind 或同目录 CSS Module。图片使用相对路径，由两端各自打包。
3. 新增独立地址时，从 [Pages.tsx](src/Pages.tsx) 导出页面，在 [routes.ts](src/config/routes.ts) 定义地址。Web 在 [app](../../apps/web/src/app) 增加薄路由文件，桌面在 [App.tsx](../../apps/desktop/src/renderer/src/App.tsx) 增加匹配。普通组件无需注册路由。
4. 页面内的链接和跳转统一从 `@platform/navigation` 导入。Web 映射到 Next.js，桌面映射到窗口内的散列地址。共享代码的 `@/` 指向本包的 src，避免导入 Next.js、Electron 或 Node.js。
5. 请求统一经过 `src/lib/api/client.ts`。修改接口时同步核对契约、服务端授权与桌面协议的路径、方法和请求头限制。不要把令牌放进地址或跨窗口共享。

## 验收

在仓库根目录运行 `bun run check` 检查两端类型、模块边界、Web 浏览器和全栈流程。图形环境下额外运行 `bun run --filter @dayweave/desktop test` 验证 Electron 构建和窗口交互。共享模块的单元测试目前由 `apps/web/test/unit` 执行。
