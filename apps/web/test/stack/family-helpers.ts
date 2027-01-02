import { webOrigin } from "../fixtures/web-origin";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Page, visit, network } from "../fixtures/client";

export const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
export const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });

// 同一用例的所有页面和模拟丢响应的请求都要使用同一个隔离服务。
export function stackApi() {
  const api = process.env[`STACK_API_${test.info().parallelIndex}`];

  if (!api || !/^http:\/\/127\.0\.0\.1:\d+$/.test(api)) {
    throw new Error("请从仓库根目录运行 bun run test:e2e");
  }

  return api;
}

export async function routeStack(page: Page) {
  const api = stackApi();
  const inbox = process.env[`STACK_INBOX_${test.info().parallelIndex}`];

  if (!inbox) {
    throw new Error("缺少全栈测试收件箱");
  }

  // 保留客户端固定的来源和 API 地址，仅把网络请求转到测试进程。
  await network(page).route("**/*", (route) => {
    const url = new URL(route.request().url());

    if (url.origin === "http://localhost:3000") {
      return route.continue({ url: webOrigin() + url.pathname + url.search });
    }

    if (url.origin === "http://127.0.0.1:4000") {
      return route.continue({ url: api + url.pathname + url.search });
    }

    return route.abort();
  });

  return inbox;
}

export async function login(page: Page, email: string) {
  const inbox = await routeStack(page);
  await visit(page, "/login");
  await page.getByLabel("测试邮箱").fill(email);
  await button(page, "获取验证码").click();
  await expect(page.getByRole("status")).toContainText("收件箱");
  const code = await readFile(join(inbox, email), "utf8");
  await page.getByLabel("邮箱验证码").fill(code);
  await button(page, "登录").click();
  await expect(heading(page, "个人空间")).toBeVisible();
  return code;
}

export async function createHome(page: Page, name = "春日小屋") {
  if (await heading(page, "个人空间").isVisible()) {
    await button(page, "家庭").click();
  }

  await page.getByLabel("家庭名称").fill(name);
  await page.getByLabel("我的称呼").fill("小雨");
  await button(page, "创建家庭").click();
  await expect(heading(page, name)).toBeVisible();
  await expect(button(page, "添加记事")).toBeEnabled();
}

export async function invite(owner: Page) {
  await button(owner, "切换家庭").click();
  await owner.getByRole("link", { name: "邀请管理" }).click();
  await button(owner, "创建邀请").click();
  return owner.locator("code").innerText();
}

export async function joinHome(member: Page, code: string) {
  await button(member, "家庭").click();
  await member.getByText("加入家庭", { exact: true }).click();
  await member.getByLabel("邀请码").fill(code);
  await member.getByLabel("加入后的称呼").fill("小满");
  await button(member, "确认加入").click();
}
