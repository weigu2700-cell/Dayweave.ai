import { z } from "zod";

export { isOverdue, shiftDay } from "@dayweave/core/days";
export const calendarDate = z.iso
  .date()
  .refine((day) => !day.startsWith("0000"));

// 浏览器和移动端都以本地自然日作为日历入口，不能直接截取 UTC 日期。
export function localDay(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-${String(date.getDate()).padStart(2, "0")}`;
}
