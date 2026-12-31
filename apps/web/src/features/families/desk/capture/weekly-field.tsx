import type { TaskOverlapIndex } from "@dayweave/contracts/task-overlap";
import { OverlapNotice } from "../shared/overlap-notice";
import { useText } from "@/lib/i18n/language";
import type { MemberId } from "@dayweave/contracts/identifiers";
import { maxWeeklyCount, taskAssigneeAt, type CreateTask } from "@dayweave/contracts";
import { control } from "@dayweave/ui/web/task-fields";
import { ChevronDown, Repeat2 } from "lucide-react";
import type { Person } from "../types";
import { RotationPicker, type rotationIssue } from "./rotation-picker";
import motion from "../shared/motion.module.css";

const counts = Array.from({ length: maxWeeklyCount - 1 }, (_, index) => index + 2);

type WeeklyProps = {
  overlaps: TaskOverlapIndex;
  draft: CreateTask;
  dates: string[];
  assignees: Person[];
  issue?: ReturnType<typeof rotationIssue>;
  changeRotation: (ids: MemberId[]) => void;
  change: (count?: number) => void;
};

export function WeeklyField({ overlaps, draft, dates, assignees, change, changeRotation, issue }: WeeklyProps) {
  const { t } = useText();

  const occurrences = draft.weeklyCount ? dates : draft.date ? [draft.date] : [];

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <label className="relative flex w-44 items-center">
        <Repeat2 aria-hidden size={16} className={`pointer-events-none absolute left-2.5 ${draft.weeklyCount ? "text-blue-600" : "text-slate-500"}`} />
        <select aria-label={t("repeatSchedule")} className={`${control} cursor-pointer appearance-none pr-6 pl-8`}
          value={draft.weeklyCount ?? ""} onChange={(event) => change(Number(event.target.value) || undefined)}>
          <option value="">{t("noRepeat")}</option>
          {counts.map((times) => <option key={times} value={times}>{t("weeklyTimes", { times })}</option>)}
        </select>
        <ChevronDown aria-hidden size={13} className="pointer-events-none absolute right-2 text-slate-500" />
      </label>
      {draft.weeklyCount && draft.rotation && (
        <RotationPicker issue={issue} people={assignees} order={draft.rotation} limit={draft.weeklyCount} change={changeRotation} />
      )}
      {draft.weeklyCount && !issue && <WeeklyPreview draft={draft} dates={dates} assignees={assignees} />}
      {!issue && draft.time && occurrences.map((date, index) => {
        const assigneeId = taskAssigneeAt(draft, index);
        const tasks = overlaps.at({ date, time: draft.time, assigneeId });

        if (!tasks.length) {
          return null;
        }

        return (
          <div key={date} className="order-3 w-full min-w-0">
            <OverlapNotice tasks={tasks} date={draft.weeklyCount ? date : undefined}
              name={assignees.find((person) => person.id === assigneeId)?.name} />
          </div>
        );
      })}
    </div>
  );
}

function WeeklyPreview({ draft, dates, assignees }: Pick<WeeklyProps, "draft" | "dates" | "assignees">) {
  const { t, locale } = useText();

  if (!dates.length) {
    return <span role="alert" className="text-xs">{t(draft.date ? "weeklyOverflow" : "weeklyNeedsDate")}</span>;
  }

  function owner(index: number) {
    const id = taskAssigneeAt(draft, index);
    const name = assignees.find((person) => person.id === id)?.name;
    const reserved = [t("unassigned"), t("staleMember"), t("rotateFamily")];
    return name && reserved.includes(name) ? t("memberName", { name }) : name ?? t(id ? "staleMember" : "unassigned");
  }

  const weekday = new Date(dates[0]).toLocaleDateString(locale, { timeZone: "UTC", weekday: "long" });
  const formatter = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC", month: "short", day: "numeric",
    year: dates.some((date) => date.slice(0, 4) !== dates[0].slice(0, 4)) ? "numeric" : undefined,
  });

  return (
    <div role="status" className="contents">
      <span className="wrap-anywhere text-xs text-slate-600">
        {weekday} {draft.time}{!draft.rotation && <> · {t("assignee")} {owner(0)}</>}
      </span>
      <div className={`${motion.preview} order-2 flex w-full flex-wrap gap-1 text-xs tabular-nums text-blue-800`}>
        {dates.map((date, index) => (
          <time key={date} dateTime={date} className="max-w-full rounded-md bg-blue-50 px-2 py-1 wrap-anywhere">
            {formatter.format(new Date(date))}
            {draft.rotation && <span className="ml-1.5 font-medium">{owner(index)}</span>}
          </time>
        ))}
      </div>
    </div>
  );
}
