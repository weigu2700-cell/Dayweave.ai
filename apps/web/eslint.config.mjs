import { resolve } from "node:path";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// 家庭页面负责组装各功能，其他功能只依赖本域与基础设施。
const domains = {
  auth: [],
  personal: ["auth/session/SessionProvider.tsx"],
  members: [],
  invitations: [],
  families: [
    "auth/session/SessionProvider.tsx",
    "members/api/members.ts",
    "members/index.tsx",
    "invitations/index.tsx",
    "invitations/components/JoinFamily.tsx",
  ],
};

const taskBoard = "src/features/families/components/task";
const workspace = "src/features/families/components/workspace";
const desk = `${taskBoard}/Desk`;
const deskSections = [
  "Composer", "TaskTiles", "TaskEditor", "DayRail", "PollBoard",
  "Navigation.tsx", "DeskHeader.tsx", "SpaceMenu.tsx", "HandoffList.tsx", "TrashPopup.tsx",
];

const familyHooks = "src/features/families/hooks";
const personal = "src/features/personal";
const personalViews = `${personal}/components`;
const zones = [
  { target: "../../apps/web/src/app", from: personal, except: ["index.tsx"] },
  { target: `${personal}/api`, from: personal, except: ["api"] },
  { target: `${personal}/utils`, from: personal, except: ["utils"] },
  { target: `${personal}/hooks`, from: personal, except: ["api", "hooks", "utils"] },
  { target: personalViews, from: `${personal}/index.tsx` },
  ...["plan", "goal", "sharing"].map((group) => ({
    target: `${personalViews}/${group}`,
    from: personalViews,
    except: group === "plan" ? ["plan", "goal/GoalMeter.tsx"] : [group],
  })),
  ...[["goal", "GoalBoard"], ["plan", "PlanList"]].map(([group, section]) => ({
    target: [`${personal}/index.tsx`, `${personalViews}/${group}/!(${section})/**`, `${personalViews}/${group}/*.tsx`],
    from: `${personalViews}/${group}/${section}`,
    except: ["index.tsx"],
  })),
  {
    target: familyHooks,
    from: "src/features/families",
    except: ["hooks", "api", "utils"],
  },
  { target: workspace, from: taskBoard },
  { target: taskBoard, from: workspace, except: ["index.tsx"] },
  { target: [`${desk}/shared`, `${desk}/types.ts`], from: desk, except: ["shared", "types.ts"] },
  ...deskSections.map((name) => ({
    target: `${desk}/${name}`,
    from: desk,
    except: [name, "shared", "types.ts"],
  })),
  { target: ["src/lib", "src/config", "src/components"], from: ["../../apps/web/src/app", "src/features"] },
  { target: "src/features", from: "../../apps/web/src/app" },
  ...Object.entries(domains).map(([name, allowed]) => ({
    target: `src/features/${name}`,
    from: "src/features",
    except: [name, ...allowed],
  })),
];

const workspaceRoot = resolve(import.meta.dirname, "../../packages/workspace");
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    settings: {
      next: { rootDir: import.meta.dirname },
      "import/resolver": { typescript: { project: resolve(import.meta.dirname, "tsconfig.json") } },
    },
  },
  {
    files: ["src/**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      "import/no-restricted-paths": ["error", { basePath: workspaceRoot, zones }],
    },
  },
  {
    files: ["src/app/**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    ignores: [
      "src/app/**/{page,layout,loading,error,global-error,template,not-found,default}.tsx",
      "src/app/**/{route,manifest,robots,sitemap}.ts",
    ],
    rules: {
      "no-restricted-syntax": ["error", {
        selector: "Program",
        message: "app 仅放路由文件，业务实现请移至 features，通用请求请移至 lib。",
      }],
    },
  },
  {
    files: ["src/**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    ignores: ["src/lib/api/client.ts"],
    rules: {
      "no-restricted-globals": ["error", {
        name: "fetch",
        message: "请通过 lib/api/client 发送请求，统一处理认证、超时和错误。",
      }],
      "no-restricted-properties": ["error", ...["window", "globalThis", "self"].map((object) => ({
        object,
        property: "fetch",
        message: "请通过 lib/api/client 发送请求。",
      }))],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
