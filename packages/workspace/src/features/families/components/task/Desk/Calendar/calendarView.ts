import { formatCalendarDay } from "@dayweave/i18n/calendar";
import type { Item, Person } from "../types";
import { minutes, weekOf } from "./layout.ts";
import { monthDays } from "./month.ts";

const colors = ["purple", "green", "amber", "blue", "rose"].map((tone) => `var(--calendar-${tone})`);

export function ownerId(item: Item) {
  return item.person?.id ?? item.assigneeId ?? "";
}

type CalendarInput = {
  items: Item[];
  people: Person[];
  date: string;
  members: boolean;
  month?: boolean;
  hidden: string[];
  locale: string;
  unassigned: string;
};

export function calendarView({
  items, people, date, members, month, hidden, locale, unassigned,
}: CalendarInput) {
  const dates = month ? monthDays(date) : members ? [date] : weekOf(date);
  const tasks = items.filter(
    (item) => item.date && dates.includes(item.date) && !item.completed,
  );
  // 空档建议要考虑隐藏成员的安排，只有展示按筛选条件缩小范围。
  const sameDay = tasks.filter((item) => item.date === date);
  const owners = people.map((p, i) => ({
    ...p,
    color: colors[i % colors.length],
  }));

  for (const { person } of tasks) {
    if (person && !owners.some((owner) => owner.id === person.id)) {
      owners.push({ ...person, color: "var(--muted)" });
    }
  }

  // 仅查看待认领时，翻到没有匹配记事的日期仍保留空列。
  if (items.some((item) => !item.completed && !ownerId(item))) {
    owners.push({ id: "", name: unassigned, color: "var(--muted)" });
  }

  const shown = owners.filter((p) => !hidden.includes(p.id));
  const active = shown.length ? shown : owners;
  const excluded = shown.length ? hidden : [];
  const selected = active.map((p) => p.id);
  const visible = tasks.filter((task) => selected.includes(ownerId(task)));

  function dayEntries(day: string) {
    const entries = visible.filter((task) => task.date === day);

    if (month) {
      // 全天排在钟点之前，相同时间保留原列表顺序。
      entries.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
    }

    return entries;
  }

  const columns = members && !month
    ? active.map((p) => ({
        key: p.id,
        label: p.name,
        entries: visible.filter((task) => ownerId(task) === p.id),
      }))
    : dates.map((day) => ({
        key: day,
        label:
          formatCalendarDay(day, locale, "weekday") +
          " " +
          Number(day.slice(-2)),
        entries: dayEntries(day),
      }));
  const times = visible.flatMap((task) =>
    task.time ? [minutes(task.time), minutes(task.endTime || task.time)] : [],
  );
  const first = Math.floor(Math.min(480, ...times) / 60);
  const hours = Math.floor(Math.max(1200, ...times) / 60) - first + 1;
  return { sameDay, owners, selected, excluded, visible, columns, first, hours };
}
