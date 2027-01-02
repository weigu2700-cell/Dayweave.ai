import { expect, test, type Page, network, selectPage } from "../fixtures/client";
import { button, createHome, invite, joinHome, login, stackApi } from "./family-helpers";

// 保留真实事务，只截断浏览器收到的创建响应。
async function loseSaveResponse(owner: Page) {
  await network(owner).route("**/tasks", async (route) => {
    const result = await route.fetch({ url: stackApi() + new URL(route.request().url()).pathname });
    expect(result.status()).toBe(201);
    await route.abort();
  }, { times: 1 });
}

test("每周课程重试不重复，另一位家人可单独取消本周并恢复", async ({ page: owner, newPage }) => {
  const now = new Date();
  await owner.clock.setFixedTime(now);
  await login(owner, "weekly-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  await owner.getByRole("link", { name: "家庭概览" }).click();
  await expect(button(owner, "添加记事")).toBeEnabled();
  await button(owner, "添加孩子记事").click();
  await expect(owner.getByLabel("安排日期")).not.toHaveValue("");
  await owner.getByLabel("记事标题").fill("钢琴课");
  await owner.getByLabel("安排时间").fill("16:30");
  await owner.getByLabel("负责人", { exact: true }).selectOption({ label: "小雨（我）" });
  const repeat = owner.getByLabel("重复安排");
  await repeat.selectOption("4");
  await expect(owner.getByRole("status").filter({ hasText: "小雨" }).locator("time")).toHaveCount(4);

  await loseSaveResponse(owner);
  await button(owner, "添加 4 次").click();
  const retry = button(owner, "重试保存 · 4 次");
  await expect(retry).toBeEnabled();
  await repeat.selectOption("3");
  await expect(button(owner, "另存为新记事 · 3 次")).toBeVisible();
  await repeat.selectOption("4");
  await retry.click();
  const title = "编辑记事：钢琴课";
  await expect(button(owner, title)).toHaveCount(1);
  await button(owner, "全部安排").click();
  await expect(button(owner, title)).toHaveCount(4);
  const member = await newPage();

  try {
    await member.clock.setFixedTime(now);
    await login(member, "weekly-member@example.test");
    await joinHome(member, code);
    await button(member, title).click();
    await expect(member.getByRole("dialog")).toContainText("仅修改本次");
    await button(member, "删除记事").click();
    await expect(member.getByRole("alertdialog")).toContainText("接送");
    await button(member, "移入回收站").click();
    await expect(button(member, title)).toHaveCount(0);
    await button(member, "全部安排").click();
    await expect(button(member, title)).toHaveCount(3);
    await expect(button(member, title).first()).toContainText("2/4");

    // 第二次转交给自己，其余次数保留原负责人，撤销只还原本次。
    const second = button(member, title).first();
    await second.click();
    const dialog = member.getByRole("dialog");
    await dialog.getByLabel("负责人", { exact: true }).selectOption({ label: "小满（我）" });
    await dialog.getByLabel("安排时间").fill("17:00");
    await button(member, "确认修改").click();
    await expect(second).toContainText("17:00");
    await expect(second.getByTitle("钢琴课的负责人：小满")).toBeVisible();
    await expect(member.getByTitle("钢琴课的负责人：小雨")).toHaveCount(2);
    await button(member, "撤销修改").click();
    await expect(second).toContainText("16:30");
    await expect(member.getByTitle("钢琴课的负责人：小雨")).toHaveCount(3);

    await owner.reload();
    await button(owner, "回收站").click();
    await button(owner, "恢复记事").click();
    await expect(owner.getByRole("alertdialog")).toContainText("每周 · 1/4");
    await button(owner, "确认恢复").click();
    await expect(owner.getByText("回收站为空")).toBeVisible();
    await button(owner, "关闭").click();
    await expect(button(owner, title)).toContainText("1/4");
    await expect(button(owner, title)).toContainText("16:30");
  } finally {
    await member.close();
  }
});

test("家人轮值按预览顺序保存，离组只解除本人的分配", async ({ page: owner, newPage }) => {
  await login(owner, "rotation-owner@example.test");
  await createHome(owner);
  const code = await invite(owner);
  const member = await newPage();

  try {
    await login(member, "rotation-member@example.test");
    await joinHome(member, code);
    await expect(button(member, "添加记事")).toBeEnabled();
    await owner.getByRole("link", { name: "家庭概览" }).click();
    await expect(button(owner, "添加记事")).toBeEnabled();
    await button(owner, "添加家务记事").click();
    await expect(owner.getByLabel("安排日期")).not.toHaveValue("");
    await owner.getByLabel("记事标题").fill("浇花");
    await owner.getByLabel("重复安排").selectOption("4");
    await owner.getByLabel("负责人", { exact: true }).selectOption({ label: "家人轮值" });
    const order = owner.getByRole("group", { name: "轮值顺序" });
    await order.getByRole("button", { name: "小雨", exact: true }).click();
    const guest = order.getByRole("button", { name: "小满", exact: true });
    await guest.click();
    await guest.press("Alt+ArrowLeft");
    await expect(guest).toBeFocused();
    await expect(guest).toHaveAccessibleDescription("轮值顺序 1");
    const names = ["小满", "小雨", "小满", "小雨"];
    await expect(owner.getByRole("status").locator("time")).toContainText(names);
    await loseSaveResponse(owner);
    await button(owner, "添加 4 次轮值").click();
    const retry = button(owner, "重试保存 · 4 次");
    await expect(retry).toBeEnabled();
    await member.reload();
    await button(member, "全部安排").click();
    const rows = button(member, "编辑记事：浇花");
    await expect(rows).toHaveCount(4);
    await expect(rows).toContainText(names);

    await button(member, "切换家庭").click();
    await member.getByRole("link", { name: "家庭成员" }).click();
    await button(member, "退出家庭").click();
    await button(member, "确认退出").click();
    await expect(member.getByRole("heading", { name: "个人空间" })).toBeVisible();
    // 便签仍在加载时，最新成员名单也必须能阻止误改轮值。
    const note = Promise.withResolvers<void>();

    await network(owner).route("**/note", async (route) => {
      await note.promise;
      await route.fallback();
    });

    try {
      const reading = network(owner).waitForRequest("**/note");
      await selectPage(owner);
      await owner.evaluate(() => window.dispatchEvent(new Event("focus")));
      await reading;
      await expect(order).toContainText("先重试");
    } finally {
      note.resolve();
    }

    await retry.click();
    await expect(owner.getByLabel("记事标题")).toHaveValue("");
    await button(owner, "全部安排").click();
    await expect(owner.getByTitle("浇花的负责人：待认领")).toHaveCount(2);
    await expect(owner.getByTitle("浇花的负责人：小雨")).toHaveCount(2);
  } finally {
    await member.close();
  }
});

test("新建时跨分类预览同刻安排，轮值换序实时更新且仍可保存", async ({ page }) => {
  await login(page, "preview-weekly@example.test");
  await createHome(page);
  await button(page, "切换家庭").click();
  await page.getByRole("link", { name: "家庭成员" }).click();
  await button(page, "添加成员").click();
  await page.getByPlaceholder("家庭称呼", { exact: true }).fill("小满");
  await button(page, "添加成员").click();
  await expect(page.getByText("小满", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "家庭概览" }).click();
  await expect(button(page, "添加记事")).toBeEnabled();
  await button(page, "添加采购记事").click();
  const time = page.getByLabel("安排时间");
  const person = page.getByLabel("负责人", { exact: true });
  const repeat = page.getByLabel("重复安排");
  await page.getByLabel("记事标题").fill("取水果");
  await time.fill("17:30");
  await person.selectOption({ label: "小满" });
  await repeat.selectOption("3");
  await button(page, "添加 3 次").click();
  await expect(button(page, "编辑记事：取水果")).toBeVisible();

  await button(page, "添加孩子记事").click();
  await page.getByLabel("记事标题").fill("接孩子");
  await time.fill("17:30");
  await person.selectOption({ label: "小满" });
  const notices = page.getByRole("status").filter({ hasText: "取水果" });
  await expect(notices).toHaveCount(1);
  await time.fill("17:31");
  await expect(notices).toHaveCount(0);
  await time.fill("17:30");
  await repeat.selectOption("3");
  await expect(notices).toHaveCount(3);
  await person.selectOption("rotation");
  const order = page.getByRole("group", { name: "轮值顺序" });
  // 从单人分配切换时，小满保留在首位，负责第一、三次。
  const owner = order.getByRole("button", { name: "小雨", exact: true });
  await owner.click();
  await expect(notices).toHaveCount(2);
  await owner.press("Alt+ArrowLeft");
  await expect(notices).toHaveCount(1);
  await button(page, "添加 3 次轮值").click();
  await expect(button(page, "编辑记事：接孩子")).toBeVisible();
  await expect(notices).toHaveCount(0);
});

test("每周采购的子清单独立保存，完成首周不改变下一周", async ({ page }) => {
  await login(page, "weekly-checklist@example.test");
  await createHome(page);
  await button(page, "添加采购记事").click();
  await page.getByLabel("记事标题").fill("每周补货");
  await button(page, "添加子项").click();
  await page.getByLabel("子项 1", { exact: true }).fill("燕麦");
  await page.getByLabel("重复安排").selectOption("2");
  await button(page, "添加 2 次").click();
  const step = page.getByRole("checkbox", { name: "燕麦" });
  const task = page.getByRole("checkbox", { name: "每周补货" });
  await step.click();
  await expect(step).toBeChecked();
  await task.click();
  await expect(task).toBeChecked();
  await page.reload();
  await button(page, "全部安排").click();
  await expect(task).toHaveCount(2);
  await expect(step).toHaveCount(2);
  const rows = page.getByRole("listitem").filter({ has: task });
  const first = rows.filter({ hasText: "1/2" });
  const next = rows.filter({ hasText: "2/2" });
  await expect(first.getByRole("checkbox", { name: "每周补货" })).toBeChecked();
  await expect(first.getByRole("checkbox", { name: "燕麦" })).toBeChecked();
  await expect(next.getByRole("checkbox", { name: "每周补货" })).not.toBeChecked();
  await expect(next.getByRole("checkbox", { name: "燕麦" })).not.toBeChecked();
});
