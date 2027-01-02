export function shiftDay(iso: string, offset: number): string | null {
  const day = new Date(iso + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + offset);
  const year = day.getUTCFullYear();
  return year >= 1 && year <= 9999 ? day.toISOString().slice(0, 10) : null;
}

// 按查看者本地自然日判断，今天的钟点即使已过也不算逾期。
export function isOverdue(task: { date: string | null; completed: boolean }, today: string) {
  return !task.completed && task.date !== null && task.date < today;
}
