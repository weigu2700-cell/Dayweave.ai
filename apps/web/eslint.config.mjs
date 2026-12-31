import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// 家庭页面负责组装各功能，其他功能只依赖本域与基础设施。
const domains = {
  auth: [],
  personal: ["auth/session/session-provider.tsx"],
  members: [],
  invitations: [],
  families: [
    "auth/session/session-provider.tsx",
    "members/api/members.ts",
    "members/components/members.tsx",
    "invitations/components/invitations.tsx",
    "invitations/components/join-family.tsx",
  ],
};

const taskBoard = "src/features/families/components/TaskBoard";
const desk = `${taskBoard}/Desk`;
const deskSections = [
  "Composer", "TaskTiles", "TaskEditor", "DayRail", "PollBoard",
  "Navigation.tsx", "DeskHeader.tsx", "SpaceMenu.tsx", "HandoffList.tsx", "TrashPopup.tsx",
];

const familyHooks = "src/features/families/hooks";
const personal = "src/features/personal";
const zones = [
  { target: "src/app", from: personal, except: ["index.tsx"] },
  { target: `${personal}/api`, from: personal, except: ["api"] },
  { target: `${personal}/utils`, from: personal, except: ["utils"] },
  { target: `${personal}/hooks`, from: personal, except: ["api", "hooks", "utils"] },
  { target: `${personal}/components`, from: `${personal}/index.tsx` },
  ...["GoalBoard", "PlanList"].map((section) => ({
    target: [`${personal}/index.tsx`, `${personal}/components/*.tsx`, `${personal}/components/!(${section})/**`],
    from: `${personal}/components/${section}`,
    except: ["index.tsx"],
  })),
  {
    target: familyHooks,
    from: "src/features/families/navigation",
    except: ["pending-completion.ts"],
  },
  {
    target: familyHooks,
    from: [taskBoard, "src/features/families/workspace", "src/features/families/pages"],
  },
  { target: [`${desk}/shared`, `${desk}/types.ts`], from: desk, except: ["shared", "types.ts"] },
  ...deskSections.map((name) => ({
    target: `${desk}/${name}`,
    from: desk,
    except: [name, "shared", "types.ts"],
  })),
  { target: ["src/lib", "src/config", "src/components"], from: ["src/app", "src/features"] },
  { target: "src/features", from: "src/app" },
  ...Object.entries(domains).map(([name, allowed]) => ({
    target: `src/features/${name}`,
    from: "src/features",
    except: [name, ...allowed],
  })),
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      "import/no-restricted-paths": ["error", { basePath: import.meta.dirname, zones }],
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
    ignores: ["src/lib/http/client.ts"],
    rules: {
      "no-restricted-globals": ["error", {
        name: "fetch",
        message: "请通过 lib/http/client 发送请求，统一处理认证、超时和错误。",
      }],
      "no-restricted-properties": ["error", ...["window", "globalThis", "self"].map((object) => ({
        object,
        property: "fetch",
        message: "请通过 lib/http/client 发送请求。",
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
