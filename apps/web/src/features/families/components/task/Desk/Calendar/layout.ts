import { shiftDay } from "@dayweave/contracts/days";

export function weekOf(date: string) {
  const offset = (new Date(date).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) =>
    shiftDay(date, index - offset),
  ).filter((iso) => iso !== null);
}

export function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

// 时点只保留标签的可点击空间。显示上的挤占不能用于判断业务冲突。
export function arrange<
  T extends { time?: string | null; endTime?: string | null },
>(items: T[]) {
  const slots = items
    .flatMap((item) => {
      if (!item.time) {
        return [];
      }

      const start = minutes(item.time);
      const end = item.endTime ? minutes(item.endTime) : start;
      return [{ item, start, end }];
    })
    .sort((a, b) => a.start - b.start);

  const groups: { slots: typeof slots; bottom: number }[] = [];

  for (const slot of slots) {
    let group = groups.at(-1);

    if (!group || group.bottom <= slot.start) {
      group = { slots: [], bottom: slot.start };
      groups.push(group);
    }

    group.bottom = Math.max(group.bottom, slot.start + 24, slot.end);
    group.slots.push(slot);
  }

  return groups;
}

// 只比较可见的家庭安排。时点不能证明之后有空，包含它的候选时段直接排除。
export function openSlots(
  items: { time?: string | null; endTime?: string | null }[],
  from: number,
) {
  const slots: number[] = [];

  for (
    let start = Math.max(480, Math.ceil(from / 30) * 30);
    start < 1200;
    start += 30
  ) {
    if (
      !items.some(
        ({ time, endTime }) =>
          time &&
          minutes(time) < start + 30 &&
          (endTime ? minutes(endTime) > start : minutes(time) >= start),
      )
    ) {
      slots.push(start);
    }
  }

  return slots;
}

type Range = { start: number; end: number; owner: string };

export function clock(minute: number) {
  return [Math.floor(minute / 60), minute % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

// 区间左闭右开，未认领不代表同一人，时点仅参与展示。
export function bands(ranges: Range[]) {
  const cuts = [
    ...new Set(ranges.flatMap(({ start, end }) => [start, end])),
  ].sort((a, b) => a - b);
  const result: { start: number; end: number; conflicts: string[] }[] = [];

  for (let i = 1; i < cuts.length; i++) {
    const start = cuts[i - 1];
    const end = cuts[i];
    const active = ranges.filter(
      (slot) => slot.start <= start && slot.end >= end,
    );

    if (active.length < 2) {
      continue;
    }

    const ids = active.map((slot) => slot.owner);
    const conflicts = [
      ...new Set(ids.filter((id, index) => id && ids.indexOf(id) !== index)),
    ].sort();
    const last = result.at(-1);

    if (last?.end === start && last.conflicts.join() === conflicts.join()) {
      last.end = end;
    } else {
      result.push({ start, end, conflicts });
    }
  }

  return result;
}

// 时点与同人区间相交时只标时刻，不虚构区间或占用整格。
export function pointConflicts(item: Range, ranges: Range[]) {
  if (!item.owner) {
    return [];
  }

  const points = new Set<number>();

  for (const other of ranges) {
    if (
      other === item ||
      other.owner !== item.owner ||
      (item.start < item.end && other.start < other.end)
    ) {
      continue;
    }

    if (
      item.start === other.start ||
      (item.start < other.end && other.start < item.end)
    ) {
      points.add(Math.max(item.start, other.start));
    }
  }

  return [...points];
}
