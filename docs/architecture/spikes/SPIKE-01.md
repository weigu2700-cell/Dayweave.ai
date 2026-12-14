# SPIKE-01 · DayWeave 的 TypeScript 7.0.2 实验

2026-12-14 · DayWeave.ai · main · d0496c3a0d25d6473759a8a190745b325cbbdb0b

**经项目负责人和架构协作 Agent 复核，暂缓升级 TypeScript 7。保留 Web 5.9.3、Mobile 和 Server 6.0.3。** TS 7 在本次实验环境中的独立类型检查快得多，三个工作区并行检查热缓存节省 0.42 秒。完整检查的收益小于样本波动，直接升级又会阻断 Nest CLI 或 Expo 的质量检查。目前没有足够收益承担双编译器维护成本。

## 1. 实验条件

- 10 核，16 GiB，macOS arm64，Node.js 26.15.0，Bun 1.4.5，hoisted。由干净 HEAD 执行 git archive，在仓库外解包为五份独立副本。未使用 Git 工作树或提交。各副本独立安装，基线冻结安装，实验组安装后复核冻结安装。对比锁文件，除 TypeScript 及其平台包外，依赖版本集合无增减。
- A 为原项目，B 的 web、mobile、server 分别只将对应应用的 typescript 改为 7.0.2。C 在根 devDependencies 给正式版增加别名 `@typescript/native: npm:typescript@7.0.2`，保留三端原有依赖和构建流程，只将各应用 typecheck 中的 tsc 指向 `node ../../node_modules/@typescript/native/bin/tsc`。Web 仍先运行 next typegen。没有改 tsconfig、质量规则、测试断言或跳过 Doctor。
- 以 /usr/bin/time -l 的 real 秒数和 maximum resident set size 计量。RSS 是命令及子进程的峰值指标，不能当作并行进程的总内存。CSV 的 real 用于统计，sec 是含外部计时器轮询的辅助值。每个性能项各 3 对，先冷再热。冷轮删除副本的 .next、next-env.d.ts、tsbuildinfo、dist、.expo、expo-env.d.ts 和相关本地工具缓存，热轮紧跟同一命令，不改源码。独立 tsc 对比固定输入、清理增量信息；无增量的场景仍会受系统缓存影响。未清空操作系统、全局 Metro、下载或网络缓存。未计安装时间。
- 各性能命令依次测量，未暂停日常后台服务。完整 check 含联网的 Expo Doctor 和全平台导出。样本有限，首轮初始化、外部响应与机器负载均会造成波动，不能据此预测 CI 或大项目。没有运行远程 CI、真机或 IDE 语言服务验收。

## 2. 基线 A

| 测项 | 缓存 | 三轮耗时（秒） | 中位数（秒） | RSS 中位数（MiB） |
|---|---|---|---:|---:|
| Web typecheck，含类型生成 | 冷 | 2.27 / 0.52 / 0.53 | 0.53 | 326.0 |
| Web typecheck，含类型生成 | 热 | 0.45 / 0.46 / 0.45 | 0.45 | 307.7 |
| Mobile typecheck | 冷 | 0.55 / 0.32 / 0.31 | 0.32 | 244.4 |
| Mobile typecheck | 热 | 0.32 / 0.33 / 0.32 | 0.32 | 242.5 |
| Server typecheck | 冷 | 0.69 / 0.51 / 0.54 | 0.54 | 363.4 |
| Server typecheck | 热 | 0.51 / 0.52 / 0.51 | 0.51 | 360.9 |
| Next 生产构建 | 冷 | 1.92 / 1.37 / 1.79 | 1.79 | 536.9 |
| Next 生产构建 | 热 | 0.83 / 0.83 / 0.86 | 0.83 | 307.1 |
| Nest 生产构建 | 冷 | 0.90 / 0.67 / 0.77 | 0.77 | 391.4 |
| Nest 生产构建 | 热 | 0.66 / 0.67 / 0.76 | 0.67 | 391.3 |
| bun run check | 冷 | 14.28 / 11.36 / 11.46 | 11.46 | 533.2 |
| bun run check | 热 | 10.33 / 10.64 / 10.72 | 10.64 | 454.1 |

## 3. 直接升级 B

| 仅升级 | 依赖与类型检查 | Lint | 构建、启动与验证 |
|---|---|---|---|
| Web | 冻结安装、三端类型检查和 Next 类型生成均通过 | 三端通过 | Next.js 16.5.1 配置加载、生产构建、生产与开发首页 HTTP 200。Nest 构建及 Vitest 两套测试通过。完整 check 六轮通过 |
| Mobile | 冻结安装、三端类型检查通过 | Web、Mobile ESLint 均退出 2，Server Oxlint 通过 | Expo 58.1.3 Doctor 19/20，退出 1。Metro /status HTTP 200，iOS、Android、Web 导出成功。Next、Nest 构建及 Vitest 两套测试通过。整体失败 |
| Server | 冻结安装、三端类型检查通过 | 三端通过 | CLI 12.0.15 的 nest build、start、start --watch 均退出 1。Next 构建和 Vitest 单测、E2E 均通过。整体失败 |

B 的两组失败实验分别运行相关子命令，保留所有错误。Web 和 Mobile 当前没有独立单测脚本。普通 Vitest 测试为 Server 单测 1 项、E2E 1 项。

### 失败机制

1. Mobile 升级后 7.0.2 被提升到根目录。虽然 parser 旁有 TS 6，ts-api-utils 2.5.0 实际加载 TS 7，TypeFlags 为 undefined。在 lib/index.cjs:787 读取 Intrinsic 时崩溃。Web ESLint 10.17.0 和 Mobile ESLint 9.39.5 一起受影响。Expo Doctor 明确要求 typescript ~6.0.3，实装 7.0.2。详见 B-mobile-lint.log 和 B-mobile-doctor.log。
2. Server 升级后 CLI 自身依赖仍是 6.0.3，但 TypeScriptBinaryLoader 优先从 process.cwd() 解析，拿到 7.0.2。getParsedCommandLineOfConfigFile 不存在，CLI 主动拒绝。原始信息为 “does not expose the programmatic compiler API”。详见 B-server-buildServer.log、server-nest-start.log、server-nest-dev.log。
3. Web 单升时根工具仍解析 6.0.3。Next 在项目内从 typescript/package.json 定位 tsc。Web 通过依赖于本次锁文件与提升布局，不能推导出所有工具已支持 7。

### 装饰器与运行时

原控制器没有构造器依赖。另在临时副本给控制器添加一个 @Injectable 的 Probe，注册到 AppModule，通过构造器注入并让健康接口实际调用它。A、C 的 Nest build 以及 B Server 的独立 TS 7 直接编译均输出 design:paramtypes = [Probe]，Node 执行编译产物后 GET /api/health 均返回 200 和 ok，注入版 E2E 也通过。B 的独立编译仅定位故障，不能算 Nest 构建通过。A、C 的常规 start 和 watch 均返回 200，修改临时响应后观察到 changed，已复原样例。

### Web 单升耗时

| 测项 | 缓存 | 三轮耗时（秒） | 中位数（秒） | RSS 中位数（MiB） |
|---|---|---|---:|---:|
| B Web 生产构建 | 冷 | 1.27 / 1.07 / 1.77 | 1.27 | 543.6 |
| B Web 生产构建 | 热 | 0.88 / 0.74 / 0.72 | 0.74 | 269.6 |
| B Web 完整 check | 冷 | 13.86 / 12.44 / 10.16 | 12.44 | 553.1 |
| B Web 完整 check | 热 | 11.35 / 9.78 / 10.37 | 10.37 | 455.3 |

## 4. 双编译器 C

三端 typecheck 的实际入口均经版本探针验证为 7.0.2。A 和 B 的工作区入口也逐项验证。C 保留原有框架依赖，构建仍由 Next、Nest 主导，ESLint 的 ts-api-utils 解析 6.0.3。普通裸 tsc 在 Web 为 5.9.3、Mobile 和 Server 为 7.0.2，因此仅添加别名后直接写 tsc 无法保证结果一致。实验保留原始 API 包，借用微软并行方案中的原生 CLI 别名，没有用兼容包替换框架依赖。

| 测项 | 缓存 | 三轮耗时（秒） | 中位数（秒） | RSS 中位数（MiB） |
|---|---|---|---:|---:|
| C Web，含 next typegen | 冷 | 1.22 / 0.17 / 0.18 | 0.18 | 132.7 |
| C Web，含 next typegen | 热 | 0.17 / 0.17 / 0.17 | 0.17 | 130.6 |
| C Mobile | 冷 | 0.08 / 0.08 / 0.08 | 0.08 | 99.9 |
| C Mobile | 热 | 0.08 / 0.08 / 0.08 | 0.08 | 98.9 |
| C Server | 冷 | 0.14 / 0.13 / 0.14 | 0.14 | 200.2 |
| C Server | 热 | 0.14 / 0.14 / 0.15 | 0.14 | 202.4 |
| A 根 typecheck | 冷 | 0.78 / 0.65 / 0.65 | 0.65 | 366.6 |
| A 根 typecheck | 热 | 0.65 / 0.62 / 0.69 | 0.65 | 367.1 |
| C 根 typecheck | 冷 | 0.30 / 0.22 / 0.24 | 0.24 | 206.3 |
| C 根 typecheck | 热 | 0.23 / 0.23 / 0.23 | 0.23 | 207.3 |
| C 完整 check | 冷 | 13.85 / 12.41 / 10.25 | 12.41 | 549.0 |
| C 完整 check | 热 | 11.07 / 10.26 / 9.43 | 10.26 | 459.7 |

A、C 完整检查均为六轮通过，涵盖三端 Lint、类型检查、Server 单测和 E2E、Web 与 Server 生产构建、Expo Doctor 20/20 和全平台导出。C 的 Next 开发与生产、Metro、Nest 运行检查通过。C 冷缓存完整检查中位数比 A 多 0.95 秒，热缓存少 0.38 秒。没有一致加速的证据。

### 同一副本直接运行编译器

对同一份已生成路由类型和源文件分别运行旧版与 7.0.2，交替测量。Web 不计 next typegen，Server 保留原 typecheck 的 --incremental false。最后两项使用 tsc -p tsconfig.build.json 测量纯编译输出，不包含 Nest CLI。

| 测项 | 缓存 | 三轮耗时（秒） | 中位数（秒） | RSS 中位数（MiB） |
|---|---|---|---:|---:|
| web 5.9.3 | 冷 | 0.45 / 0.42 / 0.46 | 0.45 | 326.8 |
| web 5.9.3 | 热 | 0.35 / 0.36 / 0.35 | 0.35 | 307.0 |
| web 7.0.2 | 冷 | 0.08 / 0.08 / 0.08 | 0.08 | 130.8 |
| web 7.0.2 | 热 | 0.07 / 0.07 / 0.07 | 0.07 | 128.7 |
| mobile 6.0.3 | 冷 | 0.42 / 0.33 / 0.31 | 0.33 | 257.0 |
| mobile 6.0.3 | 热 | 0.33 / 0.32 / 0.30 | 0.32 | 251.0 |
| mobile 7.0.2 | 冷 | 0.07 / 0.07 / 0.06 | 0.07 | 99.9 |
| mobile 7.0.2 | 热 | 0.07 / 0.07 / 0.07 | 0.07 | 99.3 |
| server 6.0.3 | 冷 | 0.62 / 0.52 / 0.51 | 0.52 | 359.3 |
| server 6.0.3 | 热 | 0.52 / 0.55 / 0.51 | 0.52 | 365.2 |
| server 7.0.2 | 冷 | 0.12 / 0.12 / 0.12 | 0.12 | 205.3 |
| server 7.0.2 | 热 | 0.12 / 0.12 / 0.12 | 0.12 | 203.8 |
| Server 纯编译 6.0.3 | 冷 | 0.49 / 0.47 / 0.48 | 0.48 | 334.7 |
| Server 纯编译 6.0.3 | 热 | 0.32 / 0.32 / 0.32 | 0.32 | 279.6 |
| Server 纯编译 7.0.2 | 冷 | 0.12 / 0.12 / 0.13 | 0.12 | 168.3 |
| Server 纯编译 7.0.2 | 热 | 0.07 / 0.07 / 0.07 | 0.07 | 129.2 |

### 诊断与文件覆盖

| 应用 | --listFilesOnly 总数（旧 → 新） | 非 node_modules 文件集合 |
|---|---|---|
| Web | 605 → 575 | 8 个相同，包括路由声明和校验文件 |
| Mobile | 666 → 665 | 2 个相同，按干净副本输入，未含开发期 Expo 自动生成文件 |
| Server | 922 → 921 | 7 个相同，包括单测、E2E 和 Vitest 配置 |

原始代码两版均无诊断。三个应用分别插入 string 赋给 number 的错误，两版均报告 TS2322 并非零退出，移除后恢复通过。Web 单升级与 C 的 Next 构建均在注入错误时失败，恢复后重建成功。

标准库与依赖声明集合存在差异。排除编译器标准库后，Web 相差 37 个文件，Mobile 和 Server 各相差 1 个。Web 的合成探针 `export type ImplicitGlobal = Chai.Assertion` 在 TS 5.9.3 下通过，7.0.2 下 TS2503。它暴露了隐式全局类型的不同，现有业务没有依赖该样例。不能保证未来诊断完全等价。

### 实验过程中的环境问题

- 清空缓存后未先构建就启动生产 Next，出现缺少 BUILD_ID；另有临时端口复用冲突。重新构建并使用动态端口后实测通过。日志 preflight-C-no-build.log 留作追踪。
- 独立 Web 探针在未生成路由时，两版都报 LayoutProps 未定义。重跑 next typegen 后再比较，结果以 generated- 开头的日志为准。保留此步骤是迁移条件。
- Expo 导出中有 NO_COLOR 与 FORCE_COLOR 的终端配色提示，不影响退出码。失败的 Expo Doctor 检查单列保留。

## 5. 决策与复评条件

- **保持基线，维护成本最低。** 当前完整流程热缓存约 10 秒。本次采用此方案。
- **只升 Web，维护成本中等。** 局部生产构建有改善，但全流程收益不足，需持续核对 Next 类型生成、隐式全局类型与 ESLint 的解析路径。
- **双编译器，维护成本中等偏高。** 若以后单独类型检查成为主要等待项，可优先评估该方案。必须显式锁定 CLI 路径，保证框架原生构建及 Doctor 原样通过，复查编辑器、CI、诊断范围和增量缓存。当前不建议引入。
- **直接全量升级，现阶段不可取。** 不通过禁用检查、放宽 SDK 要求或自制构建链绕过兼容性问题。

满足以下任一条件时重新评估 TypeScript 7。

1. 项目实际采用的 Nest CLI、Expo SDK 和 typescript-eslint 均已支持目标版本，且能通过对应的构建、启动、Doctor 和跨应用 Lint 检查。
2. 项目日常开发或 CI 的多次测量表明，类型检查已成为明显瓶颈。

复评时仍需验证完整工作流的收益和现有质量门禁，满足复评条件不代表批准升级。

## 6. 参考与证据

微软的[正式发布与并行安装说明](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/#running-side-by-side-with-typescript-6.0)解释了兼容 API 的限制。[Next.js 类型检查](https://nextjs.org/docs/app/api-reference/config/typescript#using-typescript-7)配合本地 16.5.1 包内文档核对。[Nest CLI 跟踪记录](https://github.com/nestjs/nest-cli/issues/3479)与本地 CLI 加载器相互印证。[Expo 类型配置](https://docs.expo.dev/guides/typescript/)的实际版本范围以本次 Doctor 为准。ESLint 解析器的[支持区间](https://typescript-eslint.io/users/dependency-versions/)排除了 7；[Oxlint 类型感知检查](https://oxc.rs/docs/guide/usage/linter/type-aware)有独立后端，不能代替 Nest 构建验收。

原始报告、计时数据 `SPIKE-01-runs.csv` 和证据包 `SPIKE-01-evidence.zip` 保存在仓库外。文中引用的日志均在证据包内，包内还保留了各变体清单和锁文件、运行探针输出、文件范围与计时汇总。

证据包 SHA-256 为 `a9b53955ca0e5a63e26369592d390d4b6da702ba8506dfc4582b8564cf5c7d0d`。
