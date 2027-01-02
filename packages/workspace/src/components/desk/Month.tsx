import { useText } from "@/lib/i18n";
import { categoryColors } from "@dayweave/ui";
import { shiftDay } from "@dayweave/core/days";
import { localDay } from "@dayweave/contracts/days";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import styles from "./dayRail.module.css";

type Item = { date: string | null; completed: boolean; category?: keyof typeof categoryColors };

type MonthProps = {
  items: Item[];
  animation?: string;
  label?: string;
  today: string;
  date: string;
  select: (iso: string) => void;
};

export function Month({ items, today, date, select, animation = "", label }: MonthProps) {
  const { t, locale, en } = useText();
  const [start, setStart] = useState((date || today).slice(0, 7) + "-01");
  const first = new Date(start + "T12:00:00");
  const weekday = new Intl.DateTimeFormat(locale, { weekday: en ? "short" : "narrow" });
  const lead = (first.getDay() + 6) % 7;
  const end = new Date(first);
  end.setMonth(first.getMonth() + 1, 0);
  const cells = Math.ceil((lead + end.getDate()) / 7) * 7;
  const events = new Map<string, Item[]>();

  for (const item of items) {
    if (item.date && !item.completed) {
      const day = events.get(item.date) ?? [];
      day.push(item);
      events.set(item.date, day);
    }
  }

  function move(offset: number) {
    const target = new Date(first);
    target.setMonth(first.getMonth() + offset);

    if (target.getFullYear() > 0 && target.getFullYear() <= 9999) {
      setStart(localDay(target));
    }
  }

  function choose(iso: string) {
    setStart(iso.slice(0, 7) + "-01");
    select(iso);
  }

  return (
    <section aria-label={label ?? t("calendar")}>
      <header className={styles.month}>
        <strong className="mr-auto text-base">{first.toLocaleDateString(locale, { year: "numeric", month: "short" })}</strong>
        <button aria-label={t("prevMonth")} onClick={() => move(-1)}><ChevronLeft size={16} /></button>
        <button aria-label={t("goToday")} className="rounded-md border border-slate-200" onClick={() => choose(today)}>{t("todayShort")}</button>
        <button aria-label={t("nextMonth")} onClick={() => move(1)}><ChevronRight size={16} /></button>
      </header>
      <div key={start} className={`${styles.days} ${animation}`}>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="pb-1.5 text-xs text-slate-500">
            {weekday.format(new Date(first).setDate(1 - lead + i))}
          </span>
        ))}
        {Array.from({ length: cells }, (_, i) => {
          const iso = shiftDay(start, i - lead);

          if (!iso) {
            return <span key={i} />;
          }

          const tasks = events.get(iso) ?? [];
          return (
            <button
              key={iso}
              aria-label={t("pendingCount", { date: iso, count: tasks.length })}
              aria-pressed={iso === date}
              aria-current={iso === today ? "date" : undefined}
              className={iso.slice(0, 7) === start.slice(0, 7) ? "" : "text-slate-400"}
              onClick={() => choose(iso)}
            >
              <b>{Number(iso.slice(8))}</b>
              <span className="flex h-1 gap-0.5">
                {tasks.slice(0, 3).map((item, index) => (
                  <i key={index} className="size-1 rounded-full" style={{ background: item.category ? categoryColors[item.category] : "var(--color-desk-blue)" }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
