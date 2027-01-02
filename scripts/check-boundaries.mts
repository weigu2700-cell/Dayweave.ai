import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";

const clients = ["contracts", "core", "api-client", "ui", "design-tokens", "i18n"];
const allowed: Record<string, string[]> = {
  core: [],
  "design-tokens": [],
  i18n: [],
  contracts: ["core"],
  "api-client": ["contracts", "core"],
  ui: ["design-tokens", "contracts"],
  workspace: clients,
  mobile: clients,
  server: ["contracts", "core"],
  desktop: [...clients, "workspace"],
  web: [...clients, "workspace"],
};

type Manifest = { dependencies?: Record<string, string>; exports?: Record<string, unknown> };
type Paths = Record<string, string[]>;

function aliases(root: string, file: string): Paths {
  const base = root === "packages/workspace" ? "tsconfig.check.json" : "tsconfig.json";
  const name = file.startsWith("apps/desktop/src/renderer/") ? "tsconfig.renderer.json" : base;
  const config = ts.readConfigFile(root + "/" + name, ts.sys.readFile);
  return config.config?.compilerOptions?.paths ?? {};
}

function resolvePath(file: string, root: string, spec: string, paths: Paths) {
  if (spec.startsWith(".")) {
    return posix.join(posix.dirname(file), spec);
  }

  for (const [pattern, targets] of Object.entries(paths)) {
    const prefix = pattern.replace(/\*$/, "");
    const matches = pattern.endsWith("*") ? spec.startsWith(prefix) : pattern === spec;

    if (matches && targets[0]) {
      return posix.join(root, targets[0].replace("*", spec.slice(prefix.length)));
    }
  }
}

function imports(file: string, text: string) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
  const names: string[] = [];

  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
        names.push(node.moduleSpecifier.text);
      }
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      names.push(node.argument.literal.text);
    } else if (ts.isExternalModuleReference(node) && ts.isStringLiteral(node.expression)) {
      names.push(node.expression.text);
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      ts.isIdentifier(node.expression) && node.expression.text === "require")) {
      const arg = node.arguments[0];

      if (arg && ts.isStringLiteralLike(arg)) {
        names.push(arg.text);
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(source);
  return names;
}

export function checkBoundaries(files: Iterable<[string, string]>) {
  const errors: string[] = [];
  const graph = new Map<string, Set<string>>();
  const manifests = new Map<string, Manifest>();

  function manifest(root: string): Manifest {
    if (!manifests.has(root)) {
      const path = root + "/package.json";
      manifests.set(root, existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {});
    }

    return manifests.get(root) ?? {};
  }

  for (const [file, text] of files) {
    const [group, owner] = file.split("/");
    const root = group + "/" + owner;
    const paths = aliases(root, file);
    const targets = graph.get(owner) ?? new Set<string>();
    graph.set(owner, targets);

    for (const spec of imports(file, text)) {
      const path = resolvePath(file, root, spec, paths);
      const match = /^@dayweave\/([^/]+)(\/.*)?$/.exec(spec);
      const target = match?.[1] ?? path?.split("/")[1];
      const label = file + " → " + spec;
      const uiPath = match?.[2] ?? path?.replace(/^packages\/ui\/src/, "");

      const sharedUi = owner === "ui" && !/^packages\/ui\/src\/(native|web)\//.test(file);

      if (["core", "contracts", "api-client", "i18n", "design-tokens"].includes(owner) &&
          /^(react|react-native|react-dom|electron|next|@nestjs)(\/|$)/.test(spec)) {
        errors.push(label + " 公共逻辑禁止依赖平台框架");
      }

      if ((sharedUi || owner === "workspace" || owner === "desktop" || owner === "web" || file.startsWith("packages/ui/src/web/")) &&
          (target === "ui" && uiPath?.startsWith("/native/") || /^react-native(\/|$)/.test(spec))) {
        errors.push(label + " 禁止依赖 Native 实现");
      }

      if ((sharedUi || owner === "mobile" || file.startsWith("packages/ui/src/native/")) &&
        (target === "ui" && uiPath?.startsWith("/web/") || /^(react-dom|next)(\/|$)/.test(spec))) {
        errors.push(label + " 禁止原生端依赖 Web");
      }

      if (owner === "workspace" && /^(next|electron)(\/|$)/.test(spec)) {
        errors.push(label + " 必须通过平台适配器");
      }

      if (path && !path.startsWith(root + "/")) {
        errors.push(label + " 禁止通过相对路径或别名跨包");
      }

      if (match && !manifest("packages/" + target).exports?.["." + (match[2] ?? "")]) {
        errors.push(label + " 未公开入口");
      }

      if (!target || target === owner) {
        continue;
      }

      targets.add(target);

      if (!allowed[owner]?.includes(target)) {
        errors.push(label + " 非法依赖方向");
      }

      if (match && !manifest(root).dependencies?.["@dayweave/" + target]) {
        errors.push(label + " 未声明依赖");
      }
    }
  }

  const visited = new Set<string>();

  function visit(name: string, stack: string[]) {
    if (stack.includes(name)) {
      errors.push("循环依赖 " + [...stack, name].join(" → "));
    } else if (!visited.has(name)) {
      visited.add(name);

      for (const child of graph.get(name) ?? []) {
        visit(child, [...stack, name]);
      }
    }
  }

  for (const name of graph.keys()) {
    visit(name, []);
  }

  return errors;
}

if (import.meta.main) {
  const paths = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  }).split("\0").filter((path) => /^(apps|packages)\/[^/]+\/src\/.*\.[cm]?[jt]sx?$/.test(path) && existsSync(path));

  for (const error of checkBoundaries(paths.map((p) => [p, readFileSync(p, "utf8")]))) {
    console.error(error);
    process.exitCode = 1;
  }
}
