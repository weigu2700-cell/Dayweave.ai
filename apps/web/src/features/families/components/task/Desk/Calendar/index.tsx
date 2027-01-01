import { shiftDay } from "@dayweave/contracts/days";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useText } from "@/lib/i18n";
import { formatCalendarDay } from "@/lib/i18n/calendarDay";
import type { Item, Person } from "../types";
import { clock, minutes, openSlots } from "./layout";
import { CalendarBlocks, ownerId } from "./CalendarBlocks";

type Props = {
  items: Item[];
  people: Person[];
  today: string;
  date: string;
  select: (day: string) => void;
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
  const tasks = items.filter((item) => item.date === date && !item.completed);
  const sameDay = tasks;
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

  const times = tasks.flatMap((task) =>
    task.time ? [minutes(task.time), minutes(task.endTime || task.time)] : [],
  );
  const first = Math.floor(Math.min(480, ...times) / 60);
  const hours = Math.floor(Math.max(1200, ...times) / 60) - first + 1;
  const previous = shiftDay(date, -1);
  const next = shiftDay(date, 1);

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

      <div className="relative mx-5 overflow-auto" style={{ height: hours * 60 }}>
        <CalendarBlocks first={first} items={tasks} owners={owners} inspect={inspect} />
      </div>
    </section>
  );
}
