import assert from "node:assert/strict";
import test from "node:test";
import { checkStyle } from "./check-typescript-style.mts";

const check = (text: string) => checkStyle("example.tsx", text);

test("checks nested branches and permits a braced else-if chain", () => {
  assert.equal(check("if (a) if (b) work(); else stop();").length, 3);
  assert.deepEqual(check("if (a) {} else if (b) {} else {}"), []);
  assert.match(check("if (a) {}\nelse {}")[0], /example\.tsx:2/);
});

test("requires one blank line on both sides of each block", () => {
  for (const statement of [
    "function work() {}",
    "const work = () => {};",
    "run = function () {};",
    "const parse = z.string().refine(value => { return !!value; });",
    "for (const x of xs) {}",
    "do {} while (retry);",
    "switch (state) {}",
    "useEffect(() => {}, []);",
    "void run(async () => {});",
    "await page.route(url, () => {});",
    "const p = new Promise((resolve) => {});",
    "const first = items.map(x => { return x; })[0];",
    "const item = items.find(x => { return x.ok; }) ?? fallback;",
    "const result = items.map(x => { return x; }).join();",
    "if (ready) {} else {}",
    "try {} catch {} finally {}",
  ]) {
    assert.equal(check("before();\n" + statement + "\nafter();").length, 2, statement);
    assert.deepEqual(check("before();\n\n" + statement + "\n\nafter();"), [], statement);
  }
});

test("distinguishes methods from ordinary properties and expression callbacks", () => {
  assert.equal(check("class A { x = 0;\nrun() {} }").length, 1);
  assert.equal(check("const a = { x: 0,\nrun() {} };").length, 1);
  assert.deepEqual(check("const a = xs.map(x => x.id);\nrender(<List items={a} />);"), []);
});

test("rejects extra or misplaced blank lines and detached handlers", () => {
  assert.equal(check("go();\n\n\nif (ok) {}").length, 1);
  assert.equal(check("class A {\n\n  run() {}\n}").length, 1);
  assert.equal(check("function f() {\n\n  go();\n}").length, 1);
  assert.equal(check("function f() {\n  go();\n\n}").length, 1);
  assert.equal(check("try {}\ncatch {}\nfinally {}").length, 2);
  assert.deepEqual(check("go();\r\n\r\n// Ready\r\nif (ok) {}"), []);
});

test("ignores blank lines inside comments and keeps valid spacing inside compact blocks", () => {
  const comment = "/* first\n\nlast */";
  assert.equal(check("go();\n" + comment + "\nif (ok) {}").length, 1);
  assert.deepEqual(check("go();\n\n" + comment + "\nif (ok) {}"), []);
  assert.deepEqual(check("class A { a() {}\n\n  b() {} }"), []);
  assert.deepEqual(check("function f() { go();\n\n  if (ok) {} }"), []);
});

test("counts Unicode line separators like other TypeScript line breaks", () => {
  for (const newline of ["\u2028", "\u2029"]) {
    assert.deepEqual(check("go();" + newline.repeat(2) + "if (ok) {}"), []);
    assert.equal(check("go();" + newline + "if (ok) {}").length, 1);
  }
});
