import { CalendarDays, CircleCheck, Pencil, Target } from "lucide-react";
import { useState } from "react";
import { formatCalendarDay } from "@/lib/i18n/calendar-day";
import { useText } from "@/lib/i18n/language";
import { GoalForm } from "./goal-form";
import type { GoalState } from "./use-goals";

export function GoalMeter({ title, percent }: { title: string; percent: number }) {
  return (
    <span role="progressbar" aria-label={title} aria-valuenow={percent} className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
      <span className={`block h-full rounded-full ${percent < 100 ? "bg-desk-blue" : "bg-emerald-500"}`} style={{ width: percent + "%" }} />
    </span>
  );
}

export function GoalBoard({ state, today, query }: { state: GoalState; today: string; query?: string }) {
  const { t, locale } = useText();
  const [editing, setEditing] = useState<string>();
  const items = state.goals;
  const matches = (goal: { title: string }) => goal.title.toLowerCase().includes(query?.trim().toLowerCase() ?? "");

  function duration(value: number) {
    const hours = Math.floor(value / 60);
    const minutes = value % 60;
    return [hours && hours + t("hours"), (minutes || !hours) && minutes + t("minutes")].filter(Boolean).join(" ");
  }

  return (
    <>
      <GoalForm state={state} />
      {state.error && <p role="alert" className="my-3">{t(state.error)}</p>}
      {!items && !state.error && <p role="status">{t("loading")}</p>}
      {items && !items.some(matches) && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-9 text-center text-muted">
          <Target size={32} className="mx-auto mb-3 text-desk-blue" />{t(state.goals?.length ? "emptyView" : "goalEmpty")}
        </div>
      )}
      {items?.map((goal) => {
        const { goalId, deadline, estimatedMinutes: total, completedMinutes: actual } = goal;
        const left = Math.max(0, total - actual);
        const percent = Math.floor(100 * (total - left) / total);
        const Icon = left ? Target : CircleCheck;

        return (
          <article hidden={!matches(goal)} key={goalId} data-achieved={!left} className="mb-3 rounded-2xl border border-blue-100 bg-linear-to-br from-blue-50 to-white p-5 data-[achieved=true]:border-emerald-100 data-[achieved=true]:from-emerald-50">
            <header className="flex flex-wrap items-center gap-2">
              <Icon size={19} className={left ? "text-desk-blue" : "text-emerald-600"} />
              <h3 className="min-w-0 flex-1 font-semibold wrap-anywhere">{goal.title}</h3>
              {deadline && (
                <span className="flex items-center gap-1 text-xs text-muted data-[late=true]:text-amber-800" data-late={!!left && deadline < today}>
                  <CalendarDays size={14} />{t("goalDue", { date: formatCalendarDay(deadline, locale, "fullDate") })}
                </span>
              )}
            </header>
            <div className="my-3 flex items-center gap-3">
              <GoalMeter title={goal.title} percent={percent} />
              <span className="text-sm tabular-nums">{percent}%</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-muted">
              <span>{t("goalActual")} {duration(actual)} / {t("goalEstimate")} {duration(total)}</span>
              <strong className={left ? "text-pine" : "text-emerald-700"}>{left ? t("goalLeft", { time: duration(left) }) : t("goalReached")}</strong>
              {editing !== goalId && <button className="ml-auto min-h-8 gap-1 px-2 text-pine" disabled={state.busy} onClick={() => setEditing(goalId)}>
                <Pencil size={14} />{t("goalUpdate")}
              </button>}
            </div>
            {editing === goalId && <GoalForm state={state} goal={goal} close={() => setEditing(undefined)} />}
          </article>
        );
      })}
    </>
  );
}
