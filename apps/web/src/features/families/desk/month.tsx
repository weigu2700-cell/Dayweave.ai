import { localDay, shiftDay } from "@dayweave/contracts/days";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { Item } from "./types";
import styles from "./day-rail.module.css";

export const colors = {
  家务: "#3e9b7d", 采购: "#db9145", 孩子: "#916dcf", 出游: "#538bcf", 其他: "#9297a8",
};

type MonthProps = {
  calendar: React.RefObject<HTMLButtonElement | null>;
  items: Item[];
  today: string;
  date: string;
  select: (iso: string) => void;
};

export function Month({ calendar, items, today, date, select }: MonthProps) {
  const [start, setStart] = useState(date.slice(0, 7) + "-01");
  const first = new Date(start + "T12:00:00");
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
    <section aria-label="家庭日历">
      <header className={styles.month}>
        <strong className="mr-auto text-base">{first.getFullYear()}年 {first.getMonth() + 1}月</strong>
        <button aria-label="上个月" onClick={() => move(-1)}><ChevronLeft size={16} /></button>
        <button ref={calendar} aria-label="回到今天" className="rounded-md border border-slate-200" onClick={() => choose(today)}>今</button>
        <button aria-label="下个月" onClick={() => move(1)}><ChevronRight size={16} /></button>
      </header>
      <div className={styles.days}>
        {Array.from("一二三四五六日", (day) => <span key={day} className="pb-1.5 text-xs text-slate-500">{day}</span>)}
        {Array.from({ length: cells }, (_, i) => {
          const iso = shiftDay(start, i - lead);

          if (!iso) {
            return <span key={i} />;
          }

          const tasks = events.get(iso) ?? [];
          return (
            <button
              key={iso}
              aria-label={`${iso}，${tasks.length} 项待办`}
              aria-pressed={iso === date}
              aria-current={iso === today ? "date" : undefined}
              className={iso.slice(0, 7) === start.slice(0, 7) ? "" : "text-slate-400"}
              onClick={() => choose(iso)}
            >
              <b>{Number(iso.slice(8))}</b>
              <span className="flex h-1 gap-0.5">
                {tasks.slice(0, 3).map((item) => (
                  <i key={item.taskId} className="size-1 rounded-full" style={{ background: colors[item.category] }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
