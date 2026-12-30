import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import ts from "typescript";

function hasBlockCallback(expression: ts.Node | undefined): boolean {
  if (!expression) {
    return false;
  }

  if (ts.isFunctionExpression(expression) || ts.isArrowFunction(expression)) {
    return ts.isBlock(expression.body);
  }

  // Follow a call through wrappers such as await, indexing and nullish fallback.
  return !!ts.forEachChild(expression, (child) => ts.isExpression(child) && hasBlockCallback(child));
}

function countBlankLines(gap: string) {
  // Only scan between siblings. A multiline comment is one token, regardless of its contents.
  const normalized = gap.replace(/\r\n?|[\u2028\u2029]/g, "\n");
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, normalized);
  let count = 0;
  let afterNewline = false;

  for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
    if (token === ts.SyntaxKind.WhitespaceTrivia) {
      continue;
    }

    if (afterNewline && token === ts.SyntaxKind.NewLineTrivia) {
      count++;
    }

    afterNewline = token === ts.SyntaxKind.NewLineTrivia;
  }

  return count;
}

function needsSpacing(node: ts.Node) {
  if (ts.isVariableStatement(node)) {
    return node.declarationList.declarations.some(({ initializer }) => hasBlockCallback(initializer));
  }

  if (ts.isPropertyAssignment(node) || ts.isPropertyDeclaration(node)) {
    return hasBlockCallback(node.initializer);
  }

  if (ts.isExpressionStatement(node) || ts.isReturnStatement(node) || ts.isExportAssignment(node)) {
    return hasBlockCallback(node.expression);
  }

  return (
    (ts.isFunctionLike(node) && "body" in node && node.body) ||
    ts.isClassDeclaration(node) ||
    ts.isBlock(node) ||
    ts.isIfStatement(node) ||
    ts.isTryStatement(node) ||
    ts.isSwitchStatement(node) ||
    ts.isIterationStatement(node, false)
  );
}

export function checkStyle(filename: string, text: string) {
  const source = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, true);
  const lines = text.split(/\r\n?|\n|\u2028|\u2029/);
  const errors: string[] = [];
  const lineAt = (pos: number) => source.getLineAndCharacterOfPosition(pos).line;
  const report = (line: number, message: string) => errors.push(`${filename}:${line + 1} ${message}`);

  function checkSpacing(siblings: readonly ts.Node[]) {
    for (let i = 1; i < siblings.length; i++) {
      const previous = siblings[i - 1];
      const next = siblings[i];

      if (!needsSpacing(previous) && !needsSpacing(next)) {
        continue;
      }

      const start = lineAt(next.getStart());
      const gap = text.slice(previous.end, next.getStart());

      if (countBlankLines(gap) !== 1) {
        report(start, "块与相邻语句之间应留一行空行");
      }
    }
  }

  function checkBlock(block: ts.Node) {
    const brace = block.getChildren().find((child) => child.kind === ts.SyntaxKind.OpenBraceToken);

    if (!brace) {
      return;
    }

    const open = source.getLineAndCharacterOfPosition(brace.end);
    const close = source.getLineAndCharacterOfPosition(block.end - 1);

    if (close.line <= open.line + 1) {
      return;
    }

    const startsBlank = !lines[open.line].slice(open.character).trim() && !lines[open.line + 1].trim();
    const endsBlank = !lines[close.line].slice(0, close.character).trim() && !lines[close.line - 1].trim();

    if (startsBlank || endsBlank) {
      report(open.line, "块的首尾不应有空行");
    }
  }

  function checkJoin(block: ts.Node, keyword: ts.Node | undefined) {
    if (!keyword) {
      throw new Error("缺少控制流关键字");
    }

    if (lineAt(block.end) !== lineAt(keyword.getStart())) {
      report(lineAt(keyword.getStart()), "else、catch 和 finally 应紧跟前一个块");
    }
  }

  function checkIf(node: ts.IfStatement) {
    const { thenStatement, elseStatement } = node;

    if (!ts.isBlock(thenStatement)) {
      report(lineAt(node.getStart()), "if 分支必须使用大括号");
    }

    if (elseStatement) {
      checkJoin(
        thenStatement,
        node.getChildren().find((child) => child.kind === ts.SyntaxKind.ElseKeyword),
      );

      if (!ts.isBlock(elseStatement) && !ts.isIfStatement(elseStatement)) {
        report(lineAt(elseStatement.getStart()), "else 分支必须使用大括号");
      }
    }
  }

  function visit(node: ts.Node) {
    if (ts.isIfStatement(node)) {
      checkIf(node);
    }

    if (ts.isTryStatement(node)) {
      if (node.catchClause) {
        checkJoin(node.tryBlock, node.catchClause);
      }

      if (node.finallyBlock) {
        const keyword = node.getChildren().find((child) => child.kind === ts.SyntaxKind.FinallyKeyword);
        checkJoin(node.catchClause?.block ?? node.tryBlock, keyword);
      }
    }

    if (ts.isBlock(node) || ts.isModuleBlock(node) || ts.isClassLike(node) || ts.isCaseBlock(node)) {
      checkBlock(node);
    }

    if (
      ts.isSourceFile(node) ||
      ts.isBlock(node) ||
      ts.isModuleBlock(node) ||
      ts.isCaseOrDefaultClause(node)
    ) {
      checkSpacing(node.statements);
    } else if (ts.isClassLike(node)) {
      checkSpacing(node.members);
    } else if (ts.isObjectLiteralExpression(node)) {
      checkSpacing(node.properties);
    }

    ts.forEachChild(node, visit);
  }

  visit(source);
  return errors;
}

if (import.meta.main) {
  const paths = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  }).split("\0");

  for (const path of paths) {
    if (!/\.[cm]?tsx?$/.test(path) || !existsSync(path)) {
      continue;
    }

    for (const error of checkStyle(path, readFileSync(path, "utf8"))) {
      console.error(error);
      process.exitCode = 1;
    }
  }
}
