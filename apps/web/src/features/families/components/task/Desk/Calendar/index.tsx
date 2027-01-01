import { shiftDay } from "@dayweave/contracts/days";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useText } from "@/lib/i18n";
import { formatCalendarDay } from "@/lib/i18n/calendarDay";
import type { Item, Person } from "../types";
import { clock, minutes, openSlots, weekOf } from "./layout";
import { CalendarBlocks, ownerId } from "./CalendarBlocks";

type Props = {
  items: Item[];
  people: Person[];
  today: string;
  date: string;
  select: (day: string) => void;
  members: boolean;
  setMembers: (value: boolean) => void;
  hidden: string[];
  hide: (ids: string[]) => void;
  disabled: boolean;
  add: (date: string, time?: string, endTime?: string) => void;
  inspect: (item: Item) => void;
};

const colors = ["purple", "green", "amber", "blue", "rose"].map((tone) => `var(--calendar-${tone})`);

export function FamilyCalendar({
  items,
  people,
  today,
  date,
  select,
  members,
  setMembers,
  hidden,
  hide,
  inspect,
  add,
  disabled,
}: Props) {
  const { t, locale } = useText();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const [suggestion, setSuggestion] = useState<{
    day: string;
    start: number;
  }>();
  const dates = members ? [date] : weekOf(date);
  const tasks = items.filter(
    (item) => item.date && dates.includes(item.date) && !item.completed,
  );
  const sameDay = tasks.filter((item) => item.date === date);
  const earliest =
    date === today ? now.getHours() * 60 + now.getMinutes() + 1 : 480;
  const preview =
    suggestion?.day === date &&
    date >= today &&
    suggestion.start >= earliest &&
    openSlots(sameDay, suggestion.start)[0] === suggestion.start
      ? suggestion.start
      : undefined;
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
    owners.push({ id: "", name: t("unassigned"), color: "var(--muted)" });
  }

  const shown = owners.filter((p) => !hidden.includes(p.id));
  const active = shown.length ? shown : owners;
  const excluded = shown.length ? hidden : [];
  const selected = active.map((p) => p.id);
  const visible = tasks.filter((task) => selected.includes(ownerId(task)));
  const columns = members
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
        entries: visible.filter((task) => task.date === day),
      }));
  const times = visible.flatMap((task) =>
    task.time ? [minutes(task.time), minutes(task.endTime || task.time)] : [],
  );
  const first = Math.floor(Math.min(480, ...times) / 60);
  const hours = Math.floor(Math.max(1200, ...times) / 60) - first + 1;
  const position = (now.getHours() - first) * 60 + now.getMinutes();
  const previous = shiftDay(date, members ? -1 : -7);
  const next = shiftDay(date, members ? 1 : 7);

  function propose(confirm = false) {
    const instant = new Date();
    const from =
      date === today ? instant.getHours() * 60 + instant.getMinutes() + 1 : 480;
    const options = date < today ? [] : openSlots(sameDay, from);

    if (confirm && preview !== undefined && options.includes(preview)) {
      add(date, clock(preview), clock(preview + 30));
      return;
    }

    const start =
      options.find((n) => preview === undefined || n > preview) ?? options[0];
    setSuggestion({ day: date, start: start ?? -1 });
  }

  function entry(item: Item) {
    const owner = owners.find((p) => p.id === ownerId(item));
    const time = t("allDay");
    const label = [time, owner?.name, item.title].join(" · ");
    return (
      <button
        key={item.taskId}
        onClick={() => inspect(item)}
        title={label}
        aria-label={label}
        style={{
          color: owner?.color,
          background: "color-mix(in srgb, currentColor 10%, var(--surface))",
        }}
        className="block size-full truncate px-1.5 py-0.5 text-left text-xs hover:brightness-95"
      >
        <span className="block truncate font-medium">{item.title}</span>
      </button>
    );
  }

  return (
    <section
      aria-label={t("calendar")}
      className="col-start-3 col-end-[-1] flex min-h-0 flex-1 flex-col bg-white text-sm"
    >
      <header className="flex flex-wrap items-center gap-2 px-5 pt-5">
        <h2 className="mr-2">{formatCalendarDay(date, locale, "fullDate")}</h2>
        <button
          disabled={!previous}
          aria-label={previous ?? undefined}
          onClick={() => previous && select(previous)}
        >
          <ChevronLeft size={18} />
        </button>
        <button
          disabled={!next}
          aria-label={next ?? undefined}
          onClick={() => next && select(next)}
        >
          <ChevronRight size={18} />
        </button>
        <button
          className="border border-slate-200 px-3 py-1"
          onClick={() => select(today)}
        >
          {t("today")}
        </button>
        <button
          disabled={date < today || disabled}
          onClick={() => propose()}
          className="ml-auto px-2 py-1 text-indigo-700"
        >
          {preview === undefined ? t("findSlot") : t("anotherSlot")}
        </button>
        <button
          className="bg-indigo-600 px-3 py-1 text-white"
          disabled={disabled}
          onClick={() => add(date)}
        >
          {t("calendarAdd")}
        </button>
        <div className="flex rounded-lg bg-slate-100 p-1">
          {[false, true].map((mode) => (
            <button
              key={String(mode)}
              className="px-3 py-1 aria-pressed:bg-white aria-pressed:shadow-sm"
              aria-pressed={members === mode}
              onClick={() => setMembers(mode)}
            >
              {mode ? t("calendarMembers") : t("calendarWeek")}
            </button>
          ))}
        </div>
      </header>
      {suggestion?.day === date && (suggestion.start >= 0 || !openSlots(sameDay, earliest).length) && (
        <div className="mx-5 mt-2 flex flex-wrap items-center gap-3 rounded-xl bg-indigo-50 px-3 py-2 text-xs">
          <span>
            {preview !== undefined
              ? t("visibleSlot")
              : suggestion.start < 0
                ? t("noSlot")
                : t("expiredSlot")}
          </span>
          {preview !== undefined && (
            <button
              className="border border-dashed border-indigo-400 px-2 py-1 text-indigo-800"
              disabled={disabled}
              onClick={() => propose(true)}
            >
              {clock(preview)}–{clock(preview + 30)} · {t("slotDraft")}
            </button>
          )}
          <button onClick={() => setSuggestion(undefined)}>{t("close")}</button>
        </div>
      )}
      <div className="flex items-center gap-3 overflow-x-auto px-5 py-4">
        <button
          className="shrink-0 px-2 aria-pressed:text-indigo-700"
          aria-pressed={selected.length === owners.length}
          onClick={() => hide([])}
        >
          {t("all")}
        </button>
        {owners.map(({ id, name, color }) => (
          <button
            key={id}
            aria-pressed={selected.includes(id)}
            className="shrink-0 gap-2 px-2 py-1 aria-[pressed=false]:opacity-45"
            onClick={() =>
              hide(
                selected.includes(id)
                  ? selected.length === 1
                    ? []
                    : [...excluded, id]
                  : excluded.filter((key) => key !== id),
              )
            }
          >
            <i className="size-2 rounded-full" style={{ background: color }} />
            {name}
          </button>
        ))}
      </div>
      <div
        className="grid flex-1 content-start overflow-auto scroll-pt-12 scroll-pl-[58px] border-t border-slate-100"
        style={{
          gridTemplateColumns: `58px repeat(${columns.length}, minmax(110px, 1fr))`,
        }}
      >
        <div className="sticky top-0 left-0 z-20 bg-white" />
        {columns.map(({ key, label }) => (
          <button
            key={key}
            className="sticky top-0 z-10 truncate bg-white py-3 aria-pressed:text-indigo-700 disabled:opacity-100"
            aria-pressed={!members && key === date}
            disabled={members}
            onClick={() => {
              select(key);
              setMembers(true);
            }}
          >
            {label}
          </button>
        ))}
        {visible.some((item) => !item.time) && (
          <>
            <span className="sticky left-0 z-10 bg-white p-2 text-xs text-slate-500">
              {t("allDay")}
            </span>
            {columns.map(({ key, entries }) => (
              <div
                key={key}
                className="grid min-w-0 auto-rows-[24px] grid-cols-1 gap-1 p-1"
              >
                {entries.filter((task) => !task.time).map(entry)}
              </div>
            ))}
          </>
        )}
        <div className="sticky left-0 z-[3] bg-white text-center text-xs tabular-nums text-slate-500">
          {Array.from({ length: hours }, (_, i) => (
            <div key={i} className="h-[60px]">
              {String(first + i).padStart(2, "0")}:00
            </div>
          ))}
        </div>
        {columns.map(({ key, entries }) => (
          <div
            key={key}
            className="relative border-l border-slate-100"
            style={{
              background:
                "repeating-linear-gradient(var(--calendar-line) 0 1px, transparent 1px 60px)",
            }}
          >
            {!members && key === date && preview !== undefined && (
              <button
                disabled={disabled}
                aria-label={t("slotDraft")}
                onClick={() => propose(true)}
                className="absolute inset-x-1 h-[30px] truncate border border-dashed border-indigo-400 bg-indigo-50 text-xs text-indigo-800"
                style={{ top: preview - first * 60 }}
              >
                {clock(preview)} · {t("slotDraft")}
              </button>
            )}
            {(members ? date : key) === today &&
              position >= 0 &&
              position < hours * 60 && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 z-[2] border-t border-indigo-500"
                  style={{ top: position }}
                >
                  <span className="absolute -top-1 size-2 rounded-full bg-indigo-500" />
                </div>
              )}
            <CalendarBlocks
              first={first}
              items={entries}
              owners={owners}
              inspect={inspect}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
