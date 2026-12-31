import { z } from 'zod';
import type { FamilyTask } from '@dayweave/contracts/tasks';

export const calendarDate = z.iso.date().refine((day) => !day.startsWith('0000'));

// 按查看者本地自然日判断，今天的钟点即使已过也不算逾期。
export function isOverdue(task: Pick<FamilyTask, 'date' | 'completed'>, today: string) {
  return !task.completed && task.date !== null && task.date < today;
}

export function shiftDay(iso: string, offset: number): string | null {
  const day = new Date(iso + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + offset);
  const year = day.getUTCFullYear();
  return year >= 1 && year <= 9999 ? day.toISOString().slice(0, 10) : null;
}

// 浏览器和移动端都以本地自然日作为日历入口，不能直接截取 UTC 日期。
export function localDay(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-${String(date.getDate()).padStart(2, "0")}`;
}
