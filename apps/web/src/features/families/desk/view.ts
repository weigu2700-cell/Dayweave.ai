import { taskDraftSchema } from "@dayweave/contracts";
import { isOverdue, shiftDay } from "@dayweave/contracts/days";
import type { Item } from "./types";

const views = ["today", "overdue", "week", "unscheduled", "all", "review", "done", "search"] as const;
type View = typeof views[number];

export function viewName(key: string) {
  return views.find((view) => view === key);
}

export function deskView(items: Item[], today: string, selected: string, query: string, viewer?: string) {
  const last = shiftDay(today, 6) ?? "9999-12-31";
  const category = taskDraftSchema.shape.category.safeParse(selected).data;
  const active = items.filter((item) => !item.completed);
  const filters: Record<View, (item: Item) => boolean> = {
    search: () => true,
    today: (item) => item.date === today,
    overdue: (item) => isOverdue(item, today),
    week: (item) => !!item.date && item.date >= today && item.date <= last,
    unscheduled: (item) => !item.date,
    all: () => true,
    review: (item) => viewer
      ? !!item.handoffTo && (item.assigneeId === viewer || item.handoffTo === viewer)
      : !!item.conflict || !item.person,
    done: (item) => item.completed,
  };
  const counts: Record<string, number> = {};

  for (const [name, matches] of Object.entries(filters)) {
    counts[name] = active.filter(matches).length;
  }

  if (viewer) {
    counts.review = active.filter((item) => item.handoffTo === viewer).length;
  }

  for (const key of taskDraftSchema.shape.category.options) {
    counts[key] = active.filter((item) => item.category === key).length;
  }

  for (const { person } of active) {
    if (person) {
      counts[person.id] = (counts[person.id] ?? 0) + 1;
    }
  }

  const view = viewName(selected);
  const match = view ? filters[view] : ((item: Item) =>
    category ? item.category === category : item.date === selected || item.person?.id === selected);
  const visible = items.filter((item) => match(item) && item.title.includes(query.trim()));

  if (selected === "overdue") {
    // 同一天先列有明确钟点的安排，未定时间的排在其后。
    visible.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "")
      || (a.time ?? "24:00").localeCompare(b.time ?? "24:00"));
  }

  const done = visible.filter((item) => item.completed).length;
  return { counts, visible, done, category };
}
