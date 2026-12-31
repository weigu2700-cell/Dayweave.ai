import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });

async function login(page: Page, email: string) {
  const { STACK_API, STACK_INBOX } = process.env;

  if (!STACK_INBOX || !STACK_API || !/^http:\/\/127\.0\.0\.1:\d+$/.test(STACK_API)) {
    throw new Error("请从仓库根目录运行 bun run test:e2e");
  }

  // 保留客户端固定的来源和 API 地址，仅把网络请求转到测试进程。
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());

    if (url.origin === "http://localhost:3000") {
      return route.continue({ url: "http://127.0.0.1:4300" + url.pathname + url.search });
    }

    if (url.origin === "http://127.0.0.1:4000") {
      return route.continue({ url: STACK_API + url.pathname + url.search });
    }

    return route.abort();
  });

  await page.goto("/login");
  await page.getByLabel("测试邮箱").fill(email);
  await button(page, "获取验证码").click();
  await expect(page.getByRole("status")).toContainText("收件箱");
  const code = await readFile(join(STACK_INBOX, email), "utf8");
  await page.getByLabel("邮箱验证码").fill(code);
  await button(page, "登录").click();
  await expect(heading(page, "还没有家庭")).toBeVisible();
  return code;
}

test("退出后不能重放已经使用的验证码", async ({ page }) => {
  const email = "session@example.test";
  const code = await login(page, email);
  await button(page, "退出登录").click();
  await expect(page).toHaveURL("/login");
  await page.getByLabel("测试邮箱").fill(email);
  await page.getByLabel("邮箱验证码").fill(code);
  await button(page, "登录").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("验证码无效或已过期");
  await page.goto("/families");
  await expect(page).toHaveURL("/login");
});

async function verifySharedNote(owner: Page, member: Page) {
  await owner.getByRole("link", { name: "家庭概览" }).click();
  const first = owner.getByLabel("家庭便签");
  const second = member.getByLabel("家庭便签");
  await member.getByRole("combobox", { name: "语言" }).selectOption("en");
  await member.getByLabel("Family note").fill("Fruit 水果");
  await button(member, "Save").click();
  await expect(button(member, "Save")).toHaveCount(0);
  await button(owner, "刷新便签").click();
  await expect(first).toHaveValue("Fruit 水果");
  await member.getByRole("combobox", { name: "Language" }).selectOption("zh");
  await second.fill("准备水果");
  await first.fill("带上水壶");
  await button(owner, "保存便签").click();
  await expect(button(owner, "保存便签")).toHaveCount(0);
  await button(member, "保存便签").click();
  await expect(member.getByText("家人已更新便签")).toBeVisible();
  await expect(second).toHaveValue("准备水果");
  await button(member, "采用新版").click();
  await expect(second).toHaveValue("带上水壶");
  await second.fill("");
  await button(member, "确认清空").click();
  await expect(button(member, "确认清空")).toHaveCount(0);
  await owner.reload();
  await expect(first).toBeEnabled();
  await expect(first).toHaveValue("");
  await button(owner, "切换家庭").click();
}

test("成员加入后可协作编辑便签，退出后所有者列表同步更新", async ({ page: owner, browser }) => {
  await login(owner, "owner@example.test");
  await owner.getByLabel("家庭名称").fill("春日小屋");
  await owner.getByLabel("我的称呼").fill("小雨");
  await button(owner, "创建家庭").click();
  await expect(heading(owner, "春日小屋")).toBeVisible();
  await owner.reload();
  await button(owner, "切换家庭").click();
  await owner.getByRole("link", { name: "邀请管理" }).click();
  await button(owner, "创建邀请").click();
  const code = await owner.locator("code").innerText();
  const member = await browser.newPage({ locale: "zh-CN" });

  try {
    await login(member, "member@example.test");
    await member.getByText("加入家庭", { exact: true }).click();
    await member.getByLabel("邀请码").fill(code);
    await member.getByLabel("加入后的称呼").fill("小满");
    await button(member, "确认加入").click();
    await expect(heading(member, "春日小屋")).toBeVisible();

    await verifySharedNote(owner, member);
    await button(member, "切换家庭").click();

    for (const page of [owner, member]) {
      await page.getByRole("link", { name: "家庭成员" }).click();
    }

    await expect(owner.getByText("小满", { exact: true })).toBeVisible();
    await expect(member.getByText("小雨", { exact: true })).toBeVisible();
    await expect(button(member, "移除")).toHaveCount(0);
    await button(member, "退出家庭").click();
    await button(member, "确认退出").click();
    await expect(heading(member, "还没有家庭")).toBeVisible();
    await owner.reload();
    await expect(owner.getByText("小雨（我）")).toBeVisible();
    await expect(owner.getByText("小满", { exact: true })).toHaveCount(0);
  } finally {
    await member.close();
  }
});

test("家庭记事的钟点在刷新后保留，清除日期也会清除时间", async ({ page }) => {
  await login(page, "clock@example.test");
  await page.getByLabel("家庭名称").fill("周末小屋");
  await page.getByLabel("我的称呼").fill("小满");
  await button(page, "创建家庭").click();
  await expect(button(page, "添加记事")).toBeEnabled();
  await button(page, "添加孩子记事").click();
  await expect(page.getByLabel("分类", { exact: true })).toHaveValue("孩子");
  await page.getByLabel("记事标题").fill("接孩子");
  await page.getByLabel("安排时间").fill("16:30");
  await button(page, "添加记事").click();
  const edit = button(page, "编辑记事：接孩子");
  await expect(edit.locator(":scope > span").first()).toHaveText("16:30");
  await page.reload();
  await expect(edit.locator(":scope > span").first()).toHaveText("16:30");
  await edit.click();
  const dialog = page.getByRole("dialog");
  const release = Promise.withResolvers<void>();

  await page.route("**/tasks/*", async (route) => {
    await release.promise;
    await route.fallback();
  }, { times: 1 });

  await dialog.getByLabel("安排时间").fill("17:30");
  await button(page, "确认修改").click();
  await expect(button(page, "确认修改")).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  try {
    await edit.click();
    await expect(dialog).toBeHidden();
  } finally {
    release.resolve();
  }

  await expect(edit.locator(":scope > span").first()).toHaveText("17:30");
  await edit.click();
  await expect(dialog.getByLabel("安排时间")).toHaveValue("17:30");
  await dialog.getByLabel("安排日期").fill("");
  await expect(dialog.getByLabel("安排时间")).toBeDisabled();
  await expect(dialog.getByLabel("安排时间")).toHaveValue("");
  await button(page, "确认修改").click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await page.getByRole("button", { name: /^稍后安排/ }).click();
  await expect(edit.locator(":scope > span").first()).toHaveText("待安排");
});

test("分配给无账号家人后可按成员筛选、转交自己和取消分配", async ({ page }) => {
  await login(page, "assignee@example.test");
  await page.getByLabel("家庭名称").fill("花园小屋");
  await page.getByLabel("我的称呼").fill("小雨");
  await button(page, "创建家庭").click();
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: "家庭成员" }).click();
  await button(page, "添加成员").click();
  await page.getByPlaceholder("家庭称呼", { exact: true }).fill("小满");
  await button(page, "添加成员").click();
  await expect(page.getByText("小满", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "家庭概览" }).click();
  await expect(button(page, "添加记事")).toBeEnabled();
  await button(page, "添加家务记事").click();
  await page.getByLabel("负责人", { exact: true }).selectOption({ label: "小满" });
  await page.getByLabel("记事标题").fill("浇花");
  await button(page, "添加记事").click();
  const assigned = page.getByTitle("浇花的负责人：小满");
  await expect(assigned).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /小满.*1/ }).click();
  await expect(heading(page, "小满")).toBeVisible();
  await assigned.click();
  const person = page.getByRole("dialog").getByLabel("负责人", { exact: true });
  await person.selectOption({ label: "小雨（我）" });
  await button(page, "确认修改").click();
  await expect(assigned).toHaveCount(0);
  await page.getByRole("button", { name: /小雨.*1/ }).click();
  await page.getByTitle("浇花的负责人：小雨").click();
  await person.selectOption({ label: "待认领" });
  await button(page, "确认修改").click();
  await expect(page.getByTitle("浇花的负责人：小雨")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTitle("浇花的负责人：待认领")).toBeVisible();
});

test("增删草稿子项，独立勾选，预览和撤销已完成记事的修改", async ({ page }) => {
  await login(page, "steps@example.test");
  await page.getByLabel("家庭名称").fill("小屋");
  await page.getByLabel("我的称呼").fill("小雨");
  await button(page, "创建家庭").click();
  await expect(button(page, "添加记事")).toBeEnabled();
  await button(page, "添加采购记事").click();
  await expect(page.getByLabel("分类", { exact: true })).toHaveValue("采购");
  await page.getByLabel("记事标题").fill("超市采购\n周末");
  await button(page, "添加子项").click();
  await button(page, "添加记事").click();
  await expect(page.getByRole("alert").filter({ hasText: "子项 1 限 1 至 100 字" })).toBeVisible();
  await page.getByLabel("子项 1", { exact: true }).fill("牛奶");
  await button(page, "添加子项").click();
  await page.getByLabel("子项 2", { exact: true }).fill("面包");
  await button(page, "移除子项 1").click();
  await expect(page.getByLabel("子项 1", { exact: true })).toHaveValue("面包");
  await button(page, "添加子项").click();
  await page.getByLabel("子项 2", { exact: true }).fill("鸡蛋");
  await button(page, "添加记事").click();
  const task = page.getByRole("checkbox", { name: "超市采购" });
  const eggs = page.getByRole("checkbox", { name: "鸡蛋" });
  await eggs.click();
  await expect(eggs).toBeChecked();
  await expect(task).not.toBeChecked();
  await task.click();
  await expect(task).toBeChecked();
  await page.reload();
  await expect(task).toBeChecked();
  await expect(eggs).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "面包" })).not.toBeChecked();
  await eggs.click();
  await expect(eggs).not.toBeChecked();
  await expect(task).toBeChecked();

  await button(page, "编辑记事：超市采购 周末").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("记事标题")).toHaveValue("超市采购\n周末");
  await dialog.getByLabel("记事标题").fill("野餐准备");
  await dialog.getByLabel("分类", { exact: true }).selectOption("出游");
  await dialog.getByLabel("子项 2", { exact: true }).fill("水果");
  const preview = dialog.getByRole("region", { name: "变更预览" });
  await expect(preview).toContainText("超市采购");
  await expect(preview).toContainText("野餐准备");
  await expect(preview).toContainText("鸡蛋");
  await expect(preview).toContainText("水果");
  await button(page, "确认修改").click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("checkbox", { name: "野餐准备" })).toBeChecked();
  const fruit = page.getByRole("checkbox", { name: "水果" });
  await expect(fruit).not.toBeChecked();

  // 撤销只恢复编辑字段，保留保存之后发生的勾选。
  await fruit.click();
  await expect(fruit).toBeChecked();
  await button(page, "撤销修改").click();
  await expect(task).toBeChecked();
  await expect(button(page, "撤销修改")).toHaveCount(0);
  await page.reload();
  await expect(task).toBeChecked();
  await expect(eggs).toBeChecked();
  await button(page, "编辑记事：超市采购 周末").click();
  await expect(dialog.getByLabel("分类", { exact: true })).toHaveValue("采购");
});
