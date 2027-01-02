const styles = {
  weekday: { weekday: "long" },
  monthDay: { month: "short", day: "numeric" },
  fullDate: { year: "numeric", month: "short", day: "numeric" },
  withWeekday: { year: "numeric", month: "short", day: "numeric", weekday: "short" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const formats = new Map<string, Intl.DateTimeFormat>();

// 输入是契约已校验的 YYYY-MM-DD。解析和展示统一使用 UTC，不能按设备时区折算自然日。
export function formatCalendarDay(day: string, locale: string, style: keyof typeof styles) {
  const key = `${locale}:${style}`;
  let format = formats.get(key);

  if (!format) {
    format = new Intl.DateTimeFormat(locale, { ...styles[style], timeZone: "UTC" });
    formats.set(key, format);
  }

  return format.format(Date.parse(day));
}
