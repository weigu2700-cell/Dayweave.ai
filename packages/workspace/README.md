# DayWeave 共享工作区

Web 和 Electron 都从 `@dayweave/workspace` 加载业务界面，从 `@dayweave/workspace/styles.css` 加载主题和全局样式。两个窗口分别维护登录会话，账号偏好通过后端同步。

## 新增功能

1. 已有页面加功能时，在 `src/features/<业务>/` 内新增组件、Hook 和请求，在该业务入口挂载。两个客户端直接使用同一实现。跨业务组件放在 `src/components`，不依赖业务的基础控件放在 `packages/ui/src/web`。
2. 同步更新 `packages/i18n/src/zh.json` 和同目录的 `en.json`。样式使用主题变量、Tailwind 或同目录 CSS Module。图片使用相对路径，由两端各自打包。
3. 新增独立地址时，从 [Pages.tsx](src/Pages.tsx) 导出页面，在 [routes.ts](src/config/routes.ts) 定义地址。Web 在 [app](../../apps/web/src/app) 增加薄路由文件，桌面在 [App.tsx](../../apps/desktop/src/renderer/src/App.tsx) 增加匹配。普通组件无需注册路由。
4. 页面内的链接和跳转统一从 `@platform/navigation` 导入。Web 映射到 Next.js，桌面映射到窗口内的散列地址。共享代码的 `@/` 指向本包的 src，避免导入 Next.js、Electron 或 Node.js。
5. 请求统一经过 `src/lib/api/client.ts`。修改接口时同步核对契约、服务端授权与桌面协议的路径、方法和请求头限制。不要把令牌放进地址或跨窗口共享。

### 示例：家庭日历

[日历页面](src/features/families/components/task/Desk/Calendar/index.tsx) 负责视图切换和用户操作。[视图计算](src/features/families/components/task/Desk/Calendar/calendarView.ts) 负责按成员筛选和分列。只修改冲突色块时优先检查 [CalendarBlocks](src/features/families/components/task/Desk/Calendar/CalendarBlocks.tsx)，不要把冲突判定复制进组件。

- 日期移动和逾期判断从 `@dayweave/core/days` 导入，区间判定从 `@dayweave/core/overlap` 导入。算法用例放在 core，筛选和视图组合用例留在客户端。
- 日期展示使用 `@dayweave/i18n/calendar`。设备本地日期和输入校验仍由 `@dayweave/contracts/days` 提供。
- `@dayweave/api-client/access` 判断错误是否需要重新核对家庭访问权。具体资源不存在时仍须核实成员身份，权限最终由服务端判定。

## 验收

在仓库根目录运行 `bun run check` 检查两端类型、模块边界、Web 浏览器和全栈流程。图形环境下额外运行 `bun run --filter @dayweave/desktop test` 验证 Electron 构建和窗口交互。共享包单测用 `bun run test:packages`。应用适配及页面测试保留在 Web 工程。双账号联调用 `bun run test:desktop:stack`，需图形桌面、Chrome 和测试数据库。

Web 和 Electron 共用的 Playwright 场景放在 [test](test/calendar.mts)，通过 `@dayweave/workspace/test/calendar` 导入。两端各自准备登录和家庭数据，再传入 Playwright 的 Page。共享场景只操作界面、断言业务结果。以周历为例，两端都检查视图保留、空档预填和时间校验，Web 全栈测试继续验证真实保存与多账号同步，桌面测试单独验证窗口隔离、协议和路由。

## 示例：给家庭日程增加新展示字段

1. 在 contracts 对应的 Schema 约定字段，服务端按当前家庭和分享权限返回。日期与区间运算复用 core。
2. 在 api-client 对应领域更新响应解析。工作区在 `src/lib/api/client.ts` 绑定固定来源，业务代码不得另建凭据存储。
3. 在 `src/features/families` 实现一次显示。通过 i18n 词条、ui/web 控件和主题变量呈现。移动端按需要使用 ui/native 和同一组语义色，不依赖 DOM。
4. 修改现有页面无需新路由。新增地址时经 `@dayweave/workspace/routes` 暴露地址，并在两端注册。导航适配契约在 `types/navigation.d.ts`，两个宿主和工作区均有独立类型检查。
