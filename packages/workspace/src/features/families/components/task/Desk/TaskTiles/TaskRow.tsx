import { useId } from "react";
import type { TaskOverlapIndex } from "@dayweave/contracts/task-overlap";
import { formatCalendarDay } from "@dayweave/i18n/calendar";
import { useText } from "@/lib/i18n";
import { Tick } from "@dayweave/ui/web/tick";
import { ArrowRightLeft, Repeat2, TriangleAlert } from "lucide-react";
import { TaskOwner } from "../shared/Avatar";
import type { Item } from "../types";
import styles from "./index.module.css";

type RowProps = {
  overlaps: TaskOverlapIndex;
  item: Item;
  busy: boolean;
  overdueOn?: string;
  change: (task: Item, done: boolean) => void;
  inspect: (task: Item) => void;
  step: (task: Item, stepId: string, done: boolean) => void;
};

export function TaskRow({ item, overlaps, overdueOn, busy, change, inspect, step }: RowProps) {
  const description = useId();
  const { t, locale } = useText();
  const count = overlaps.count(item);
  const notice = count ? t("sameTime", { count }) : item.conflict;
  const originalDate = (overdueOn || item.weekly) && item.date
    ? formatCalendarDay(
        item.date,
        locale,
        item.date.slice(0, 4) === overdueOn?.slice(0, 4) ? "monthDay" : "fullDate",
      )
    : null;
  const time = item.endTime ? `${item.time}–${item.endTime}` : item.time;
  const schedule = originalDate ?? time ?? item.date ?? t("later");
  const occurrence = item.weekly ? t("occurrence", item.weekly) : undefined;
  const checkboxLabel = occurrence ? [item.title, occurrence, schedule].join(" · ") : item.title;

  return (
    <li className={styles.item}>
      <div
        className={`${styles.row} -mx-1 flex items-center gap-1 rounded-lg px-1`}
      >
        <label className={styles.line}>
          <Tick
            className={styles.tick}
            title={checkboxLabel}
            done={item.completed}
            busy={busy}
            toggle={(done) => change(item, done)}
          />
          <span className="line-clamp-2 wrap-anywhere" title={item.title}>
            {item.title}
          </span>
        </label>
        <button
          className={`${styles.schedule} min-h-8 shrink-0 gap-2 px-1 text-xs text-[#555f71] tabular-nums`}
          aria-label={t("edit", { title: item.title })}
          onClick={() => inspect(item)}
          aria-describedby={notice && !item.completed ? `${description} ${description}-notice` : description}
        >
          {item.weekly && (
            <span className="flex items-center gap-1 text-xs" title={occurrence}>
              <Repeat2 size={14} aria-hidden />{item.weekly.index}/{item.weekly.count}
            </span>
          )}
          <span className="grid justify-items-end leading-4 data-weekly:min-w-24" data-weekly={item.weekly ? "" : undefined}>
            <span className={overdueOn ? "font-medium text-amber-900" : undefined}>{schedule}</span>
            {originalDate && item.time && <span>{time}</span>}
          </span>
          <span
            title={t("taskOwner", {
              title: item.title,
              name: item.person?.name ?? t("unassigned"),
            })}
          >
            {item.person ? <TaskOwner person={item.person} weekly={!!item.weekly} /> : t("claim")}
          </span>
        </button>
        <span id={description} className="sr-only">
          {occurrence}{" "}
          {t("scheduleOwner", {
            date: originalDate && item.time ? `${originalDate} ${item.time}` : schedule,
            name: item.person?.name ?? t("unassigned"),
          })}
        </span>
      </div>
      {item.handoffTo && (
        <div className="ml-6 flex items-center gap-1 pb-2 text-xs font-medium">
          <ArrowRightLeft size={13} aria-hidden />
          <span className="truncate">{t("awaitingReply", { name: item.recipient?.name ?? t("staleMember") })}</span>
        </div>
      )}
      {notice && !item.completed && (
        <div id={`${description}-notice`} className="ml-6 flex items-center gap-1 pb-1.5 text-xs text-[#985a32]">
          <TriangleAlert size={14} aria-hidden />
          {notice}
        </div>
      )}
      {!!item.steps?.length && (
        <div
          className={`mt-0.5 mb-[5px] grid grid-cols-2 gap-[3px] bg-[#ffffff82] px-[9px] py-[7px] rounded-[10px] ${styles.steps}`}
        >
          <div className="col-span-full flex items-center justify-between px-1 text-xs font-medium tabular-nums">
            {t("checklist")}
            <span>
              {item.steps.filter((step) => step.done).length} / {item.steps.length}
            </span>
          </div>
          {item.steps.map(({ stepId, title, done }) => (
            <label className={styles.line} key={stepId}>
              <Tick
                className={styles.tick}
                title={occurrence ? [title, occurrence, schedule].join(" · ") : title}
                done={done}
                busy={busy}
                toggle={(checked) => step(item, stepId, checked)}
              />
              <span className="line-clamp-2 wrap-anywhere" title={title}>
                {title}
              </span>
            </label>
          ))}
        </div>
      )}
    </li>
  );
}
