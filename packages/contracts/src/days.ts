export function shiftDay(iso: string, offset: number): string | null {
  const day = new Date(iso + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + offset);
  const year = day.getUTCFullYear();
  return year >= 1 && year <= 9999 ? day.toISOString().slice(0, 10) : null;
}
