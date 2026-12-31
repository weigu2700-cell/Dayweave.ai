import type { FamilySummary } from "@dayweave/contracts";

export function createFamilyLabel(families: readonly FamilySummary[], number = "编号") {
  const nameCounts = new Map<string, number>();

  for (const family of families) {
    nameCounts.set(family.name, (nameCounts.get(family.name) ?? 0) + 1);
  }

  return function label(family: FamilySummary) {
    return (nameCounts.get(family.name) ?? 0) > 1
      ? `${family.name} · ${number} ${family.familyId.slice(0, 8)}`
      : family.name;
  };
}
