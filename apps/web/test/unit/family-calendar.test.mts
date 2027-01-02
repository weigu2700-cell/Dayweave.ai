import assert from "node:assert/strict";
import test from "node:test";
import { familyTaskSchema } from "@dayweave/contracts";
import { calendarView } from "../../../../packages/workspace/src/features/families/components/task/Desk/Calendar/calendarView.ts";
import { monthDays, moveMonth } from "../../../../packages/workspace/src/features/families/components/task/Desk/Calendar/month.ts";
import {
  arrange,
  clock,
  openSlots,
  slotFrom,
  slotOptions,
  weekOf,
} from "../../../../packages/workspace/src/features/families/components/task/Desk/Calendar/layout.ts";

test("家庭周视图周一开始，跨年保持自然日", () => {
  assert.deepEqual(weekOf("2027-01-03"), [
    "2026-12-28",
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
    "2027-01-03",
  ]);
});

test("全天不占时间轴，时点无推算时长，同刻任务都能点选", () => {
  const groups = arrange([
    { time: null },
    { time: "10:00" },
    { time: "10:00", endTime: "11:00" },
    { time: "11:00" },
  ]);
  assert.equal(groups.length, 2);
  assert.deepEqual(
    groups[0].slots.map(({ start, end }) => [start, end]),
    [
      [600, 600],
      [600, 660],
    ],
  );
});

test("共同时间建议避开可见时点和区间，不推算时长，不返回过去的空档", () => {
  const scheduled = [{ time: "09:00", endTime: "10:00" }, { time: "10:15" }];
  assert.deepEqual(openSlots(scheduled, 481).slice(0, 2), [510, 630]);
  assert.deepEqual(openSlots(scheduled, 1199), []);
});

function task(date: string, time?: string, endTime?: string) {
  return familyTaskSchema.parse({
    taskId: crypto.randomUUID(),
    title: "散步",
    category: "其他",
    completed: false,
    version: 1,
    date,
    time,
    endTime,
    assigneeId: null,
  });
}

test("隐藏成员只改变显示范围，不释放其已占用的时间", () => {
  const date = "2027-01-04";
  const early = {
    ...task(date, "06:30", "07:00"),
    person: { id: "a", name: "晨" },
  };
  const late = {
    ...task(date, "21:00", "22:30"),
    person: { id: "b", name: "威" },
  };
  const view = calendarView({
    items: [early, late, { ...early, completed: true }],
    people: [early.person, late.person],
    date,
    members: false,
    hidden: ["a"],
    locale: "zh-CN",
    unassigned: "待认领",
  });
  assert.deepEqual(view.sameDay, [early, late]);
  assert.deepEqual(view.columns[0].entries, [late]);
  assert.equal(view.columns.length, 7);
  assert.deepEqual([view.first, view.hours], [8, 15]);
});

test("成员视图翻日仍保留待认领空列，筛选全部失效时恢复显示", () => {
  const input = {
    items: [task("2027-01-03")],
    people: [{ id: "a", name: "晨" }],
    date: "2027-01-04",
    members: true,
    locale: "zh-CN",
    unassigned: "待认领",
  };
  const filtered = calendarView({ ...input, hidden: ["a"] });
  assert.deepEqual(filtered.columns, [
    { key: "", label: "待认领", entries: [] },
  ]);
  const reset = calendarView({ ...input, hidden: ["a", ""] });
  assert.deepEqual(reset.selected, ["a", ""]);
  assert.deepEqual(reset.excluded, []);
});

test("相邻空档紧贴区间边界，候选止于当日最后半小时", () => {
  const slots = openSlots([{ time: "10:00", endTime: "11:00" }], 0);
  assert.ok(slots.includes(570));
  assert.deepEqual(slots.filter((start) => start >= 600 && start <= 660), [660]);
  assert.deepEqual(slots.slice(-2), [1140, 1170]);
  assert.deepEqual(openSlots([{ time: "08:00", endTime: "20:00" }], 0), []);
});

test("clock 按 24 小时补零，覆盖午夜与晚间时刻", () => {
  assert.equal(clock(0), "00:00");
  assert.equal(clock(65), "01:05");
  assert.equal(clock(600), "10:00");
  assert.equal(clock(1170), "19:30");
  assert.equal(clock(1199), "19:59");
});

test("月历只列本月，跨月保留日期并截到月末，年份不可越界", () => {
  const feb = monthDays("2024-02-19");
  assert.deepEqual([feb[0], feb.at(-1), feb.length], ["2024-02-01", "2024-02-29", 29]);
  assert.equal(moveMonth("2024-01-31", 1), "2024-02-29");
  assert.equal(moveMonth("2025-03-31", -1), "2025-02-28");
  assert.equal(moveMonth("2026-12-30", 1), "2027-01-30");
  assert.equal(moveMonth("0001-01-01", -1), null);
  assert.equal(moveMonth("9999-12-31", 1), null);
});

test("月视图从成员视图切入也按日分列，全天优先且同钟点顺序稳定", () => {
  const date = "2024-02-29";
  const items = [task(date, "17:00"), task(date), task(date, "09:00"), task(date, "09:00")];
  const view = calendarView({
    items, people: [], date, members: true, month: true, hidden: [], locale: "zh-CN", unassigned: "待认领",
  });
  assert.equal(view.columns.length, 29);
  assert.deepEqual(view.columns[28].entries, [items[1], items[2], items[3], items[0]]);
});

test("两段 90 分钟不能拼为 120 分钟，差额按最长连续空档计算", () => {
  const items = [{ time: "09:30", endTime: "18:30" }];
  assert.deepEqual(slotOptions(items, 0, 120), { starts: [], longest: 90 });
  assert.deepEqual(slotOptions(items, 0, 90), { starts: [480, 1110], longest: 90 });
  assert.deepEqual(slotOptions(items, 0, 60), { starts: [480, 510, 1110, 1140], longest: 90 });
});

test("时点截断连续空档，候选不早于当前时间且结束不晚于 20 点", () => {
  const items = [{ time: "17:45" }, { time: "20:00" }];
  assert.deepEqual(slotOptions(items, 961, 120), { starts: [1080], longest: 120 });
  assert.deepEqual(slotOptions(items, 1081, 120), { starts: [], longest: 90 });
  assert.deepEqual(slotOptions(items, 1171, 30), { starts: [], longest: 0 });
  assert.deepEqual(slotOptions(items, 481, 30).starts, openSlots(items, 481));
  assert.equal(slotOptions([], 0, 30).longest, 720);
});

test("休眠跨日后不能预填昨天的建议，今天从当前时间之后开始", () => {
  const at = new Date(2027, 0, 2, 9, 0);
  assert.deepEqual(slotOptions([], slotFrom("2027-01-01", at), 120).starts, []);
  assert.equal(slotOptions([], slotFrom("2027-01-02", at), 120).starts[0], 570);
});
