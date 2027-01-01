import assert from "node:assert/strict";
import test from "node:test";
import { familyTaskSchema, type FamilyTask } from "@dayweave/contracts";
import { taskOverlapIndex } from "@dayweave/contracts/task-overlap";

const owner = crypto.randomUUID();
const recipient = crypto.randomUUID();

function task(fields: Partial<FamilyTask> = {}) {
  return familyTaskSchema.parse({
    taskId: crypto.randomUUID(), title: "接孩子", category: "孩子", completed: false,
    assigneeId: owner, date: "2027-01-02", time: "17:30", version: 1, ...fields,
  });
}

test("按负责人和日期钟点匹配，跨分类计数，按记事 ID 排除自己", () => {
  const first = task();
  const second = task({ category: "采购" });
  const third = task();
  const index = taskOverlapIndex([first, second, third, task({ time: "17:31" }), task({ date: "2027-01-03" })]);
  assert.equal(index.count(first), 2);
  assert.deepEqual(index.others({ ...first }), [second, third]);
});

test("待交接仍由原负责人负责，预览接手不改变当前分工", () => {
  const pending = familyTaskSchema.parse({ ...task(), handoffTo: recipient });
  const existing = task({ assigneeId: pending.handoffTo });
  const index = taskOverlapIndex([pending, existing, task()]);
  assert.equal(index.count(existing), 0);
  assert.deepEqual(index.others(pending, pending.handoffTo), [existing]);
  assert.equal(index.count(pending), 1);
});

test("未分配、无日期或钟点、已完成的记事不参与匹配", () => {
  const excluded = [
    task({ assigneeId: null }), task({ time: null }),
    task({ date: null, time: null }), task({ completed: true }),
  ];

  for (const item of excluded) {
    const active = task();
    const index = taskOverlapIndex([item, active, { ...item, taskId: crypto.randomUUID() }]);
    assert.equal(index.count(active), 0);
    assert.deepEqual(index.others(item), []);
  }
});

test("没有记事 ID 的草稿显示全部同刻安排，缺少分配或钟点时不显示", () => {
  const first = task();
  const second = task({ category: "采购" });
  const { assigneeId, date, time } = first;
  const index = taskOverlapIndex([first, second, task({ completed: true }), task({ date: "2027-01-09" })]);
  assert.deepEqual(index.at({ assigneeId, date, time }), [first, second]);
  assert.deepEqual(index.at({ date, time }), []);
  assert.deepEqual(index.at({ assigneeId, date }), []);
  assert.deepEqual(index.at({ assigneeId, date: null, time }), []);
  assert.deepEqual(index.at({ assigneeId, date, time: "17:31" }), []);
});

test("区间按真实交集匹配，时点不补时长，跨成员和首尾相接除外", () => {
  const morning = task({ time: "09:00", endTime: "10:00" });
  const visit = task({ time: "09:30", endTime: "12:00" });
  const inside = task({ time: "09:59" });
  const after = task({ time: "10:00" });
  const other = familyTaskSchema.parse({ ...task({ time: "09:30" }), assigneeId: recipient });
  const index = taskOverlapIndex([morning, visit, inside, after, other]);
  assert.deepEqual(index.others(morning), [visit, inside]);
  assert.deepEqual(index.others(inside), [morning, visit]);
  assert.deepEqual(index.others(after), [visit]);
  assert.equal(index.count(other), 0);
  assert.equal(index.count(visit), 3);
});

test("个人计划不继承家庭记事的结束时间权限", async () => {
  const { createPersonalPlan, changePersonalPlan } = await import("@dayweave/contracts/personal-plans");
  const data = { title: "散步", date: "2027-01-02", time: "17:30", endTime: "18:30" };
  assert.equal(createPersonalPlan.safeParse({ ...data, planId: crypto.randomUUID() }).success, false);
  assert.equal(changePersonalPlan.safeParse({ ...data, version: 1 }).success, false);
});
