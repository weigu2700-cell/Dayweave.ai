import assert from "node:assert/strict";
import test from "node:test";
import { formatCalendarDay } from "../../../../packages/workspace/src/lib/i18n/calendarDay.ts";

test("自然日跨年、夏令时切换及闰日不随设备时区漂移", () => {
  const previous = process.env.TZ;

  try {
    for (const zone of ["America/Los_Angeles", "Pacific/Kiritimati"]) {
      process.env.TZ = zone;
      assert.equal(formatCalendarDay("2027-01-01", "en-US", "withWeekday"), "Fri, Jan 1, 2027");
      assert.equal(formatCalendarDay("2026-03-08", "en-US", "weekday"), "Sunday");
      assert.equal(formatCalendarDay("2026-11-01", "zh-CN", "weekday"), "星期日");
      assert.equal(formatCalendarDay("2024-02-29", "zh-CN", "monthDay"), "2月29日");
      assert.equal(formatCalendarDay("2024-02-29", "zh-CN", "fullDate"), "2024年2月29日");
    }
  } finally {
    if (previous === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = previous;
    }
  }
});
