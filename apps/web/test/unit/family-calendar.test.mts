import assert from "node:assert/strict";
import test from "node:test";
import { arrange, bands, openSlots, pointConflicts, weekOf } from "../../../../packages/workspace/src/features/families/components/task/Desk/Calendar/layout.ts";

test("家庭周视图周一开始，跨年保持自然日", () => {
  assert.deepEqual(weekOf("2027-01-03"), [
    "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03",
  ]);
});

test("全天不占时间轴，时点无推算时长，同刻任务都能点选", () => {
  const groups = arrange([{ time: null }, { time: "10:00" }, { time: "10:00", endTime: "11:00" }, { time: "11:00" }]);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].slots.map(({ start, end }) => [start, end]), [[600, 600], [600, 660]]);
});

test("只标真实重叠，第三人加入不拆分同人冲突", () => {
  const pair = [{ start: 540, end: 600, owner: "a" }, { start: 570, end: 720, owner: "b" }];
  assert.deepEqual(bands(pair), [{ start: 570, end: 600, conflicts: [] }]);
  assert.deepEqual(bands([...pair, { start: 540, end: 600, owner: "a" }]),
    [{ start: 540, end: 600, conflicts: ["a"] }]);
  assert.deepEqual(bands(pair.map((slot) => ({ ...slot, owner: "" }))),
    [{ start: 570, end: 600, conflicts: [] }]);
  assert.deepEqual(bands([pair[0], { start: 600, end: 620, owner: "a" }, { start: 570, end: 570, owner: "a" }]), []);
});

test("同人时点与区间起点或中间重叠，不含区间终点", () => {
  const meeting = { start: 540, end: 600, owner: "a" };
  const points = [540, 570, 570, 600].map((start) => ({ start, end: start, owner: "a" }));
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
