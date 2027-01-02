// 同一自然日内使用 HH:mm 或分钟数。区间左闭右开，缺少结束时间只表示时点。
export function overlaps<T extends number | string>(
  start: T,
  end: T | null | undefined,
  otherStart: T,
  otherEnd: T | null | undefined,
) {
  return (
    start === otherStart ||
    (start < (otherEnd ?? otherStart) && otherStart < (end ?? start))
  );
}

type Range = { start: number; end: number; owner: string };

// 区间左闭右开，未认领不代表同一人，时点仅参与展示。
export function bands(ranges: readonly Range[]) {
  const starts = ranges.map((range) => range.start);
  const ends = ranges.map((range) => range.end);
  const cuts = [...new Set([...starts, ...ends])].sort((a, b) => a - b);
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
    const last = result[result.length - 1];

    if (last?.end === start && last.conflicts.join() === conflicts.join()) {
      last.end = end;
    } else {
      result.push({ start, end, conflicts });
    }
  }

  return result;
}

// 时点与同人区间相交时只标时刻，不虚构区间或占用整格。
export function pointConflicts(item: Range, ranges: readonly Range[]) {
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

    if (overlaps(item.start, item.end, other.start, other.end)) {
      points.add(Math.max(item.start, other.start));
    }
  }

  return [...points];
}
