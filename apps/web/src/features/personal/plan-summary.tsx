import { shiftDay } from "@dayweave/contracts/days";
import type { PersonalPlan } from "@dayweave/contracts/personal-plans";
import { CalendarClock, Target } from "lucide-react";
import { formatCalendarDay } from "@/lib/i18n/calendar-day";
import { useText } from "@/lib/i18n/language";
import { GoalMeter } from "./goals/goal-board";
import type { GoalState } from "./goals/use-goals";

type Props = {
  upcoming: PersonalPlan[];
  today: string;
  goals: GoalState;
  select: (date: string) => void;
  openGoals: () => void;
};

export function PlanSummary({ upcoming, today, goals, select, openGoals }: Props) {
  const { t, locale } = useText();
  const goal = !goals.error && goals.goals?.filter((g) => g.deadline && g.estimatedMinutes > g.completedMinutes)
    .toSorted((a, b) => String(a.deadline).localeCompare(String(b.deadline)))[0];
  const percent = goal ? Math.floor(goal.completedMinutes * 100 / goal.estimatedMinutes) : 0;

  return (
    <>
      {upcoming.length > 0 && (
        <section className="mt-4 border-t border-line pt-4">
          <h2 className="mb-2 flex items-center gap-2 text-base"><CalendarClock size={17} className="text-pine" />{t("upcoming")}</h2>
          {upcoming.map(({ planId, date, time, title }) => date && (
            <button key={planId} onClick={() => select(date)} className="min-h-10 w-full gap-2 px-1 text-left text-sm">
              <span className="shrink-0 text-xs text-muted tabular-nums">
                {date === shiftDay(today, 1) ? t("tomorrow") : formatCalendarDay(date, locale, "monthDay")} {time}
              </span>
              <span className="min-w-0 flex-1 truncate">{title}</span>
            </button>
          ))}
        </section>
      )}
      {goal && goal.deadline && (
        <section className="mt-4 border-t border-line py-4">
          <h2 className="mb-3 flex items-center gap-2 text-base"><Target size={17} className="text-pine" />{t("nearGoal")}</h2>
          <button className="w-full flex-col gap-2 border border-line p-3 text-left text-sm" onClick={openGoals}>
            <span className="flex w-full gap-2"><strong className="flex-1 truncate">{goal.title}</strong>{percent}%</span>
            <GoalMeter title={goal.title} percent={percent} />
            <span className="w-full text-xs text-muted">{t("goalDue", { date: formatCalendarDay(goal.deadline, locale, "monthDay") })}</span>
          </button>
        </section>
      )}
    </>
  );
}
