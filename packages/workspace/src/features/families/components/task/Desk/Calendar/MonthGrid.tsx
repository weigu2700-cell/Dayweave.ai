import { shiftDay } from "@dayweave/core/days";
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { useText } from "@/lib/i18n";
import { ownerId, type calendarView } from "./calendarView";
import styles from "./month.module.css";

type View = ReturnType<typeof calendarView>;
type Props = Pick<View, "columns" | "owners"> & {
  date: string;
  today: string;
  select: (day: string) => void;
  open: (day: string) => void;
};

const offsets = new Map([["ArrowRight", 1], ["ArrowLeft", -1], ["ArrowUp", -7], ["ArrowDown", 7]]);

export function MonthGrid({ columns, owners, date, today, select, open }: Props) {
  const { locale } = useText();
  const lead = (new Date(columns[0].key).getUTCDay() + 6) % 7;
  const rows = Math.ceil((lead + columns.length) / 7);
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const active = useRef<HTMLButtonElement>(null);
  const moving = useRef(false);

  useLayoutEffect(() => {
    if (moving.current) {
      active.current?.focus();
      moving.current = false;
    }
  }, [date]);

  function move(event: KeyboardEvent) {
    const offset = offsets.get(event.key);

    if (!offset || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    event.preventDefault();
    const next = shiftDay(date, offset);

    if (next) {
      moving.current = true;
      select(next);
    }
  }

  const blanks = (n: number) => Array.from({ length: n }, (_, i) => <span aria-hidden key={i} className={styles.empty} />);

  return (
    <div className={styles.scroll}>
      <div className={styles.grid} style={{ gridTemplateRows: `34px repeat(${rows}, minmax(94px, 1fr))` }}>
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={styles.weekday}>{weekday.format(Date.UTC(2024, 0, i + 1))}</span>
        ))}
        {blanks(lead)}
        {columns.map(({ key, entries }) => (
          <button key={key} data-date={key} ref={date === key ? active : undefined}
            tabIndex={date === key ? 0 : -1} aria-current={today === key ? "date" : undefined}
            className={styles.day} onKeyDown={move} onClick={() => open(key)}>
            <DayContent day={key} entries={entries} owners={owners} />
          </button>
        ))}
        {blanks(rows * 7 - columns.length - lead)}
      </div>
    </div>
  );
}

function DayContent({ day, entries, owners }: { day: string; entries: View["visible"]; owners: View["owners"] }) {
  const { t, locale } = useText();
  const date = new Date(day).toLocaleDateString(locale, { dateStyle: "full", timeZone: "UTC" });
  return (
    <>
      <span className="sr-only">{t("pendingCount", { date, count: entries.length })}</span>
      <span className={styles.number} aria-hidden>{Number(day.slice(-2))}</span>
      {entries.slice(0, 2).map((item) => {
        const owner = owners.find((person) => person.id === ownerId(item));
        const label = [owner?.name, item.time || t("allDay"), item.title].join(" · ");
        return (
          <span key={item.taskId} className={styles.item} style={{ color: owner?.color }} title={label}>
            <span className="sr-only">{owner?.name}</span>
            {item.time && <time className="mr-1 tabular-nums">{item.time}</time>}{item.title}
          </span>
        );
      })}
      {entries.length > 2 && <span className={styles.more} aria-hidden>+{entries.length - 2}</span>}
    </>
  );
}
