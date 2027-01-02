import { localDay } from "@dayweave/contracts/days";
import { shiftDay } from "@dayweave/core/days";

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

// 休眠恢复时页面的日期可能尚未刷新，演示环境才使用固定日期。
export function slotFrom(date: string, at: Date, today = localDay(at)) {
  if (date < today) {
    return 1200;
  }

  return date === today ? at.getHours() * 60 + at.getMinutes() + 1 : 480;
}

export function slotOptions(
  items: Parameters<typeof openSlots>[0],
  from: number,
  duration: 30 | 60 | 90 | 120,
) {
  const starts: number[] = [];
  let previousEnd = 0;
  let consecutive = 0;
  let longest = 0;

  for (const start of openSlots(items, from)) {
    consecutive = start === previousEnd ? consecutive + 30 : 30;
    previousEnd = start + 30;
    longest = Math.max(longest, consecutive);

    // 连续段每多出半小时，就多一个可用起点。
    if (consecutive >= duration) {
      starts.push(previousEnd - duration);
    }
  }

  return { starts, longest };
}

export function clock(minute: number) {
  return [Math.floor(minute / 60), minute % 60]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}
