import { shiftDay } from "@dayweave/contracts/days";
import type { PlanSharing } from "@dayweave/contracts/personal-plans";

export const filters = ["today", "allOpen", "overdue", "planWeek", "unscheduled", "done"] as const;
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
  const sorted = plans.toSorted((a, b) =>
    (a.date ?? "9999-99-99").localeCompare(b.date ?? "9999-99-99") ||
    (a.time ?? "99").localeCompare(b.time ?? "99"),
  );
  const upcoming = sorted.filter((plan) => !plan.completed && plan.date && plan.date > today).slice(0, 2);
  const visible = sorted.filter((plan) => plan.title.toLowerCase().includes(term));

  if (selection.filter === "today") {
    const groups = new Map<string, typeof plans>();
    const sections = [
      ["overdue", visible.filter((p) => !p.completed && p.date && p.date < today)],
      ["timed", visible.filter((p) => !p.completed && p.date === today && p.time)],
      ["anytime", visible.filter((p) => !p.completed && p.date === today && !p.time)],
      ["finished", visible.filter((p) => p.completed && p.date === today)],
    ] as const;

    for (const [key, items] of sections) {
      if (items.length) {
        groups.set(key, items);
      }
    }

    return { views, groups, upcoming };
  }

  const selected = new Set(views[selection.filter]);
  const groups = Map.groupBy(visible.filter((plan) => selected.has(plan)), (plan) =>
    !plan.completed && plan.date && plan.date < today ? "overdue" : plan.date ?? "unscheduled",
  );

  return { views, groups, upcoming };
}
