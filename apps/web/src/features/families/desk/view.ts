import { taskDraftSchema } from "@dayweave/contracts";
import { shiftDay } from "@dayweave/contracts/days";
import type { Item } from "./types";

export function deskView(items: Item[], today: string, selected: string, query: string) {
  const last = shiftDay(today, 6) ?? "9999-12-31";
  const category = taskDraftSchema.shape.category.safeParse(selected).data;
  const active = items.filter((item) => !item.completed);
  const filters: Record<string, (item: Item) => boolean> = {
    搜索: () => true,
    今天: (item) => item.date === today,
    "近 7 天": (item) => !!item.date && item.date >= today && item.date <= last,
    稍后安排: (item) => !item.date,
    全部: () => true,
    待协调: (item) => !!item.conflict || !item.person,
    已完成: (item) => item.completed,
  };
  const counts: Record<string, number> = {};

  for (const [name, matches] of Object.entries(filters)) {
    counts[name] = active.filter(matches).length;
  }

  for (const key of taskDraftSchema.shape.category.options) {
    counts[key] = active.filter((item) => item.category === key).length;
  }

  for (const { person } of active) {
    if (person) {
      counts[person.id] = (counts[person.id] ?? 0) + 1;
    }
  }

  const match = filters[selected] ?? ((item: Item) =>
    category ? item.category === category : item.date === selected || item.person?.id === selected);
  const visible = items.filter((item) => match(item) && item.title.includes(query.trim()));
  const done = visible.filter((item) => item.completed).length;
  return { counts, visible, done, category };
}
