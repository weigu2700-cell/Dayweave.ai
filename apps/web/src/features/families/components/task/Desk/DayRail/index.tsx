import type { TaskOverlapIndex } from "@dayweave/contracts/task-overlap";
import { useText } from "@/lib/i18n";
import { categoryColors } from "@dayweave/ui";
import { shiftDay } from "@dayweave/contracts/days";
import { CalendarDays, ChartNoAxesColumn } from "lucide-react";
import type { SyncNote } from "../../../../api/note";
import { FamilyNoteCard } from "./FamilyNoteCard";
import { TaskOwner } from "../shared/Avatar";
import { Month } from "@/components/desk/Month";
import type { Item, Person } from "../types";
import motion from "../shared/motion.module.css";
import styles from "@/components/desk/dayRail.module.css";

type RailProps = {
  hidden: boolean;
  overlaps: TaskOverlapIndex;
  openCalendar: (date: string) => void;
  note?: SyncNote;
  busy: boolean;
  items: Item[];
  today: string;
  date: string;
  demo: boolean;
  people: Person[];
  select: (iso: string) => void;
  assist: (text: string) => void;
  inspect: (item: Item) => void;
};

export function Brief({ items, today, overlaps, inspect, busy }: Pick<RailProps, "items" | "today" | "overlaps" | "inspect" | "busy">) {
  const { t } = useText();
  const pending = items.filter((item) => item.date === today && !item.completed);
  const conflict = pending.find((item) => item.conflict || overlaps.count(item));
  const tomorrow = shiftDay(today, 1) ?? today;
  const next = items.filter((item) => item.date === tomorrow && !item.completed).length;
  const done = items.filter((item) => item.date === today && item.completed).length;

  return (
    <section className="border-b border-[#eceef1] pb-5">
      <h2 className="flex h-[68px] items-center gap-2 text-[17px]">
        <ChartNoAxesColumn size={20} className="text-[#3970f5]" />{t("brief")}
      </h2>
      {conflict && (
        <button className="mb-3 w-full justify-start gap-2 bg-rose-50 px-3 py-2 text-left text-sm text-rose-800"
          disabled={busy} onClick={() => inspect(conflict)}>
          <span className="shrink-0 font-semibold">{t("deskClash")}</span>
          <span className="min-w-0 truncate">{conflict.time} · {conflict.title}</span>
        </button>
      )}
      <div className={`${styles.summary} grid grid-cols-3 text-center text-xs text-slate-500`}>
        <span>{t("pending")}<strong className={styles.pending}>{pending.length}</strong></span>
        <span>{t("done")}<strong>{done}</strong></span>
        <span>{t("nextDay")}<strong>{next}</strong></span>
      </div>
    </section>
  );
}

function Upcoming({ items, today, inspect, openCalendar }: RailProps) {
  const { t } = useText();
  const upcoming = items
    .filter((item) => !item.completed && item.date && item.date > today)
    .sort((a, b) => `${a.date}${a.time ?? ""}`.localeCompare(`${b.date}${b.time ?? ""}`))
    .slice(0, 3);
  const tomorrow = shiftDay(today, 1) ?? today;

  return (
    <section className="mt-[19px]">
      <h3 className="mb-1.5 text-base font-semibold">{t("upcoming")}</h3>
      {upcoming.map((item) => (
        <div key={item.taskId} className="flex items-center gap-2 border-b border-[#eceef1]">
          <button className="min-w-0 flex-1 gap-3 py-2 text-left" onClick={() => inspect(item)}>
            <i className="h-[34px] w-[3px] rounded" style={{ background: categoryColors[item.category] }} />
            <span className="min-w-0 flex-1 truncate text-sm">
              {item.title}
              <small className="mt-[3px] block text-xs text-slate-500">
                {item.date === tomorrow ? t("tomorrow") : item.date}　{item.time || t("allDay")}
              </small>
            </span>
            {item.person && <TaskOwner person={item.person} weekly={!!item.weekly} />}
          </button>
          <button className="size-8 text-slate-500" title={t("locateWeek")} aria-label={t("locateWeek")}
            onClick={() => openCalendar(item.date ?? today)}>
            <CalendarDays size={16} />
          </button>
        </div>
      ))}
    </section>
  );
}

export function DayRail(props: RailProps) {
  return (
    <aside hidden={props.hidden} className="flex h-full min-w-0 flex-col border-l border-[#e9ebf0] bg-white">
      <div className={`${styles.scroll} flex-1 overflow-y-auto overscroll-contain px-[clamp(18px,1.65vw,32px)] pb-5`}>
        <Brief {...props} />
        <Upcoming {...props} />
        <FamilyNoteCard {...props} />
        <Month key={props.date} {...props} animation={motion.days} />
      </div>
    </aside>
  );
}
