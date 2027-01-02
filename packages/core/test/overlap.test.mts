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
