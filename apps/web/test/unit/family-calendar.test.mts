import assert from "node:assert/strict";
import test from "node:test";
import { familyTaskSchema } from "@dayweave/contracts";
import { calendarView } from "../../../../packages/workspace/src/features/families/components/task/Desk/Calendar/calendarView.ts";
import {
  arrange,
  bands,
  clock,
  openSlots,
  pointConflicts,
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

test("只标真实重叠，第三人加入不拆分同人冲突", () => {
  const pair = [
    { start: 540, end: 600, owner: "a" },
    { start: 570, end: 720, owner: "b" },
  ];
  assert.deepEqual(bands(pair), [{ start: 570, end: 600, conflicts: [] }]);
  assert.deepEqual(bands([...pair, { start: 540, end: 600, owner: "a" }]), [
    { start: 540, end: 600, conflicts: ["a"] },
  ]);
  assert.deepEqual(bands(pair.map((slot) => ({ ...slot, owner: "" }))), [
    { start: 570, end: 600, conflicts: [] },
  ]);
  assert.deepEqual(
    bands([
      pair[0],
      { start: 600, end: 620, owner: "a" },
      { start: 570, end: 570, owner: "a" },
    ]),
    [],
  );
});

test("同人时点与区间起点或中间重叠，不含区间终点", () => {
  const meeting = { start: 540, end: 600, owner: "a" };
  const points = [540, 570, 570, 600].map((start) => ({
    start,
    end: start,
    owner: "a",
  }));
  const items = [meeting, ...points, { start: 550, end: 550, owner: "b" }];
  assert.deepEqual(pointConflicts(meeting, items), [540, 570]);
  assert.deepEqual(pointConflicts(points[1], points), [570]);
  assert.deepEqual(pointConflicts(points[3], items), []);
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

test("不同人重叠不记冲突，同一人重复安排时冲突集合随区间变化", () => {
  const ranges = [
    { start: 540, end: 720, owner: "a" },
    { start: 540, end: 720, owner: "b" },
    { start: 570, end: 660, owner: "a" },
    { start: 600, end: 690, owner: "b" },
  ];
  assert.deepEqual(bands(ranges), [
    { start: 540, end: 570, conflicts: [] },
    { start: 570, end: 600, conflicts: ["a"] },
    { start: 600, end: 660, conflicts: ["a", "b"] },
    { start: 660, end: 690, conflicts: ["b"] },
    { start: 690, end: 720, conflicts: [] },
  ]);
});

test("未认领时点不参与冲突，也不改变区间冲突集合", () => {
  const unclaimed = { start: 600, end: 600, owner: "" };
  const ownPoint = { start: 600, end: 600, owner: "a" };
  assert.deepEqual(pointConflicts(unclaimed, [unclaimed, ownPoint]), []);
  assert.deepEqual(pointConflicts(ownPoint, [unclaimed, ownPoint]), []);

  const meeting = { start: 540, end: 600, owner: "a" };
  const overlap = { start: 540, end: 600, owner: "b" };
  assert.deepEqual(bands([meeting, overlap, { start: 570, end: 570, owner: "" }]),
    [{ start: 540, end: 600, conflicts: [] }]);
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
