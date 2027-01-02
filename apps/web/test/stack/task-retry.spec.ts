import { expect, test, network } from "../fixtures/client";
import { button, createHome, login, stackApi } from "./family-helpers";

test("创建成功后丢失响应，聚焦同步再重试不重复，主动新建同名记事仍保留", async ({ page }) => {
  await login(page, "task-retry@example.test");
  await createHome(page);
  await button(page, "全部安排").click();
  const title = page.getByLabel("记事标题");
  const tasks = button(page, "编辑记事：取快递");
  await title.fill("取快递");

  // route.fetch 不经过登录助手的转发规则。只向隔离服务写入，提交成功后再截断响应。
  await network(page).route("**/tasks", async (route) => {
    const request = route.request();
    expect(request.method()).toBe("POST");
    const result = await route.fetch({ url: stackApi() + new URL(request.url()).pathname });
    expect(result.status()).toBe(201);
    await route.abort();
  }, { times: 1 });

  await button(page, "添加记事").click();
  await expect(button(page, "重试保存")).toBeEnabled();
  await expect(button(page, "重试保存")).toBeFocused();
  await expect(title).toHaveValue("取快递");

  await page.evaluate(() => window.dispatchEvent(new Event("focus")));

  await expect(tasks).toHaveCount(1);
  await title.fill("取快递和牛奶");
  await expect(button(page, "另存为新记事")).toBeVisible();
  await title.fill("取快递");

  const retry = network(page).waitForResponse((response) =>
    response.request().method() === "POST" && response.url().endsWith("/tasks"),
  );

  await button(page, "重试保存").click();
  expect((await retry).status()).toBe(201);
  await expect(title).toHaveValue("");
  await expect(tasks).toHaveCount(1);

  await title.fill("取快递");
  await button(page, "添加记事").click();
  await expect(tasks).toHaveCount(2);
  await page.reload();
  await button(page, "全部安排").click();
  await expect(tasks).toHaveCount(2);
});
