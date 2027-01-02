import assert from "node:assert/strict";
import test from "node:test";
import { isOverdue, shiftDay } from "@dayweave/core/days";

test("按自然日偏移，闰日、跨年及四位年份边界均不受时区影响", () => {
  assert.equal(shiftDay("2024-03-01", -1), "2024-02-29");
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDay("0001-01-01", -1), null);
  assert.equal(shiftDay("9999-12-31", 1), null);
});

test("只比较未完成安排的日期，今天与未定日期不逾期", () => {
  const today = "2027-01-01";
  assert.equal(isOverdue({ date: null, completed: false }, today), false);
  assert.equal(isOverdue({ date: today, completed: false }, today), false);
  assert.equal(isOverdue({ date: "2026-12-31", completed: true }, today), false);
  assert.equal(isOverdue({ date: "2026-12-31", completed: false }, today), true);
});
