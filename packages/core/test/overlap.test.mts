import assert from "node:assert/strict";
import test from "node:test";
import { bands, overlaps, pointConflicts } from "@dayweave/core/overlap";

test("相邻区间不重叠，时点不向后推算时长", () => {
  assert.equal(overlaps("09:00", "10:00", "10:00", "11:00"), false);
  assert.equal(overlaps("09:00", "10:00", "09:30", "12:00"), true);
  assert.equal(overlaps("09:00", undefined, "09:01", null), false);
  assert.equal(overlaps("09:00", null, "09:00", undefined), true);
  assert.equal(overlaps(540, 600, 540, 540), true);
  assert.equal(overlaps(570, 570, 540, 600), true);
  assert.equal(overlaps(600, 600, 540, 600), false);
});

test("三人并行只标重叠，同一成员的第二项安排只影响实际冲突段", () => {
  const ranges = [
    { start: 540, end: 600, owner: "a" },
    { start: 570, end: 720, owner: "b" },
    { start: 580, end: 660, owner: "c" },
  ];
  assert.deepEqual(bands(ranges), [{ start: 570, end: 660, conflicts: [] }]);
  assert.deepEqual(bands([...ranges, { start: 590, end: 610, owner: "a" }]), [
    { start: 570, end: 590, conflicts: [] },
    { start: 590, end: 600, conflicts: ["a"] },
    { start: 600, end: 660, conflicts: [] },
  ]);
  const point = { start: 600, end: 600, owner: "a" };
  assert.deepEqual(pointConflicts(point, [...ranges, point]), []);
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
