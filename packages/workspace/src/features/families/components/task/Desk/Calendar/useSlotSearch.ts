import { useState } from "react";
import type { Item } from "../types";
import { clock, slotFrom, slotOptions } from "./layout";

export const durations = [30, 60, 90, 120] as const;
type Duration = (typeof durations)[number];
type Search = { day: string; duration: Duration; start?: number };

export function useSlotSearch(
  items: Item[],
  date: string,
  today: string,
  now: Date,
  add: (day: string, start: string, end: string) => void,
  demo: boolean,
) {
  const [search, setSearch] = useState<Search>();
  const current = search?.day === date && date >= today ? search : undefined;
  const duration = current?.duration ?? 30;

  function options(at: Date, length: Duration) {
    const from = slotFrom(date, at, demo ? today : undefined);
    return slotOptions(items, from, length);
  }

  const available = current && options(now, duration);
  const preview = current?.start !== undefined && available?.starts.includes(current.start)
    ? current.start : undefined;

  function find(selected?: Duration) {
    if (selected === duration && preview !== undefined) {
      return;
    }

    const length = selected ?? duration;
    const { starts } = options(new Date(), length);
    const after = length === duration ? preview : undefined;
    const start = starts.find((value) => after === undefined || value > after) ?? starts[0];
    setSearch({ day: date, start, duration: length });
  }

  function fill() {
    if (preview === undefined) {
      return;
    }

    // 确认时再校验，不把刚过期的建议静默换成另一个时段。
    if (!options(new Date(), duration).starts.includes(preview)) {
      setSearch({ day: date, duration });
      return;
    }

    add(date, clock(preview), clock(preview + duration));
  }

  return {
    duration, preview, find, fill, close: () => setSearch(undefined),
    open: !!current, longest: available?.longest ?? 0,
  };
}
