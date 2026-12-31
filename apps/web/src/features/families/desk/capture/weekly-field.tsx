import { useText } from "@/lib/i18n/language";
import { maxWeeklyCount, type CreateTask } from "@dayweave/contracts";
import { control } from "@dayweave/ui/web/task-fields";
import { ChevronDown, Repeat2 } from "lucide-react";
import type { Person } from "../types";
import motion from "../shared/motion.module.css";

const counts = Array.from({ length: maxWeeklyCount - 1 }, (_, index) => index + 2);

type WeeklyProps = {
  draft: CreateTask;
  dates: string[];
  assignees: Person[];
  change: (count?: number) => void;
};

export function WeeklyField({ draft, dates, assignees, change }: WeeklyProps) {
  const { t } = useText();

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
      {draft.weeklyCount && <WeeklyPreview draft={draft} dates={dates} assignees={assignees} />}
    </div>
  );
}

function WeeklyPreview({ draft, dates, assignees }: Omit<WeeklyProps, "change">) {
  const { t, locale } = useText();

  if (!dates.length) {
    return <span role="alert" className="text-xs">{t(draft.date ? "weeklyOverflow" : "weeklyNeedsDate")}</span>;
  }

  const person = assignees.find(({ id }) => id === draft.assigneeId);
  const name = person?.name ?? (draft.assigneeId ? t("staleMember") : t("unassigned"));
  const reserved = [t("unassigned"), t("staleMember")].includes(name);
  const weekday = new Date(dates[0]).toLocaleDateString(locale, { timeZone: "UTC", weekday: "long" });
  const formatter = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC", month: "short", day: "numeric",
    year: dates.some((date) => date.slice(0, 4) !== dates[0].slice(0, 4)) ? "numeric" : undefined,
  });

  return (
    <div role="status" className="contents">
      <span className="wrap-anywhere text-xs text-slate-600">
        {weekday} {draft.time} · {t("assignee")} {person && reserved ? t("memberName", { name }) : name}
      </span>
      <div className={`${motion.preview} flex w-full flex-wrap gap-1 text-xs tabular-nums text-blue-800`}>
        {dates.map((date) => (
          <time key={date} dateTime={date} className="rounded-md bg-blue-50 px-2 py-1">{formatter.format(new Date(date))}</time>
        ))}
      </div>
    </div>
  );
}
