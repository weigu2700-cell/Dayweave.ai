// 用 UTC 计算自然月，避免本地夏令时和 1 月 31 日直接加月造成的跨月偏移。
function monthEnd(date: string, offset: number) {
  const end = new Date(date + "T00:00:00Z");
  end.setUTCMonth(end.getUTCMonth() + offset + 1, 0);
  return end;
}

export function monthDays(date: string): string[] {
  const prefix = date.slice(0, 8);
  const length = monthEnd(date, 0).getUTCDate();
  return Array.from({ length }, (_, i) => prefix + String(i + 1).padStart(2, "0"));
}

export function moveMonth(date: string, offset: -1 | 1): string | null {
  const target = monthEnd(date, offset);

  if (target.getUTCFullYear() < 1 || target.getUTCFullYear() > 9999) {
    return null;
  }

  target.setUTCDate(Math.min(Number(date.slice(-2)), target.getUTCDate()));
  return target.toISOString().slice(0, 10);
}
