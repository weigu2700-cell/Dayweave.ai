import type { FamilySummary } from "@dayweave/contracts";

export function createFamilyLabel(families: readonly FamilySummary[]) {
  const nameCounts = new Map<string, number>();

  for (const family of families) {
    nameCounts.set(family.name, (nameCounts.get(family.name) ?? 0) + 1);
  }

  return function label(family: FamilySummary) {
    return (nameCounts.get(family.name) ?? 0) > 1
      ? `${family.name} · 编号 ${family.familyId.slice(0, 8)}`
      : family.name;
  };
}
