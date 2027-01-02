import { shiftDay } from "@dayweave/core/days";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { MonthGrid } from "./MonthGrid";
import { moveMonth } from "./month";
import { useEffect, useState, useRef } from "react";
import { useText } from "@/lib/i18n";
import { formatCalendarDay } from "@dayweave/i18n/calendar";
import type { Item, Person } from "../types";
import { clock } from "./layout";
import { SlotPicker } from "./SlotPicker";
import { useSlotSearch } from "./useSlotSearch";
import { calendarView, ownerId } from "./calendarView";
import { CalendarBlocks } from "./CalendarBlocks";

type Props = {
  demo: boolean;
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

export function FamilyCalendar({
  demo,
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
  const [month, setMonth] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const { sameDay, owners, selected, excluded, visible, columns, first, hours } =
    calendarView({ month, items, people, date, members, hidden, locale, unassigned: t("unassigned") });
  const search = useSlotSearch(sameDay, date, today, now, add, demo);
  const { preview, duration } = search;
  const position = (now.getHours() - first) * 60 + now.getMinutes();
  const previous = month ? moveMonth(date, -1) : shiftDay(date, members ? -1 : -7);
  const next = month ? moveMonth(date, 1) : shiftDay(date, members ? 1 : 7);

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
        <h2 ref={heading} tabIndex={-1} aria-live="polite" className="mr-2">
          {month ? new Date(date).toLocaleDateString(locale, { year: "numeric", month: "long", timeZone: "UTC" })
            : formatCalendarDay(date, locale, "fullDate")}
        </h2>
        <button
          disabled={!previous}
          aria-label={month ? t("prevMonth") : previous ?? undefined}
          onClick={() => previous && select(previous)}
        >
          <ChevronLeft size={18} />
        </button>
        <button
          disabled={!next}
          aria-label={month ? t("nextMonth") : next ?? undefined}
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
        {!month && <button
          disabled={date < today || disabled}
          onClick={() => search.find()}
          className="ml-auto px-2 py-1 text-indigo-700"
        >
          {preview === undefined ? t("findSlot") : t("anotherSlot")}
        </button>}
        {!month && <button
          className="bg-indigo-600 px-3 py-1 text-white"
          disabled={disabled}
          onClick={() => add(date)}
        >
          {t("calendarAdd")}
        </button>}
        <div className={`flex rounded-lg bg-slate-100 p-1 ${month ? "ml-auto" : ""}`}>
          {(["calendarWeek", "calendarMonth", "calendarMembers"] as const).map((mode) => (
            <button
              key={mode}
              className="px-3 py-1 aria-pressed:bg-white aria-pressed:shadow-sm"
              aria-pressed={mode === (month ? "calendarMonth" : members ? "calendarMembers" : "calendarWeek")}
              onClick={() => {
                setMonth(mode === "calendarMonth");

                if (mode === "calendarMonth") {
                  search.close();
                } else {
                  setMembers(mode === "calendarMembers");
                }
              }}
            >
              {t(mode)}
            </button>
          ))}
        </div>
      </header>
      {search.open && <SlotPicker search={search} disabled={disabled} />}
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
      {month ? (
        <MonthGrid columns={columns} owners={owners} date={date} today={today} select={select}
          open={(day) => {
            select(day);
            setMonth(false);
            setMembers(true);
            heading.current?.focus();
          }} />
      ) : <div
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
                onClick={search.fill}
                className="absolute inset-x-1 truncate border border-dashed border-indigo-400 bg-indigo-50 text-xs text-indigo-800"
                style={{ top: preview - first * 60, height: duration }}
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
      </div>}
    </section>
  );
}
