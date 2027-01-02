import { expect, test } from "../fixtures/client";
import { button, createHome, login } from "./family-helpers";

test("更正结束时间后清除错误，清空后可撤销并持久保存", async ({ page }) => {
  await login(page, "interval@example.test");
  await createHome(page);
  await button(page, "添加孩子记事").click();
  await page.getByLabel("记事标题").fill("读书");
  await page.getByLabel("安排时间").fill("09:00");
  await page.getByLabel("结束时间", { exact: true }).fill("10:00");
  await button(page, "添加记事").click();
  const edit = button(page, "编辑记事：读书");
  await edit.click();
  const end = page.getByRole("dialog").getByLabel("结束时间", { exact: true });
  await expect(end).toHaveValue("10:00");
  await end.fill("08:30");
  await button(page, "确认修改").click();
  const warning = page.getByText("结束时间须晚于开始时间，并在同一天。");
  await expect(warning).toBeVisible();
  await end.fill("11:00");
  await expect(warning).toHaveCount(0);
  await end.fill("");
  await button(page, "确认修改").click();
  await button(page, "撤销修改").click();
  await expect(edit).toContainText("09:00–10:00");
  await page.reload();
  await edit.click();
  await expect(end).toHaveValue("10:00");
});
