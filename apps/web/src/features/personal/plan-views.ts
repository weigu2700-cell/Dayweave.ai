import { shiftDay } from "@dayweave/contracts/days";
import type { PlanSharing } from "@dayweave/contracts/personal-plans";

export const filters = ["allOpen", "today", "overdue", "planWeek", "unscheduled", "done"] as const;
export type Filter = typeof filters[number];
export type Selection = { filter: Filter; date?: undefined } | { filter: "day"; date: string };

export function planViews(plans: PlanSharing["plans"], today: string, selection: Selection, query = "") {
  const end = shiftDay(today, 6) ?? "9999-12-31";
  const open = plans.filter((plan) => !plan.completed);
  const views = {
    allOpen: open,
    done: plans.filter((plan) => plan.completed),
    today: open.filter(({ date }) => date === today),
    overdue: open.filter(({ date }) => date && date < today),
    planWeek: open.filter(({ date }) => date && date >= today && date <= end),
    unscheduled: open.filter(({ date }) => !date),
    day: open.filter(({ date }) => date === selection.date),
  };
  const term = query.trim().toLowerCase();
  const visible = views[selection.filter].filter((item) => item.title.toLowerCase().includes(term)).toSorted((a, b) =>
    (a.date ?? "9999-99-99").localeCompare(b.date ?? "9999-99-99") ||
    (a.time ?? "99").localeCompare(b.time ?? "99"),
  );
  const groups = Map.groupBy(visible, (plan) =>
    !plan.completed && plan.date && plan.date < today ? "overdue" : plan.date ?? "unscheduled",
  );

  return { views, groups };
}
