import type { FamilyMemberSummary, FamilyRole, TaskDraft } from "@dayweave/contracts";

export const brand = { name: "DayWeave", suffix: ".ai", accent: "#14675d" };

type Category = TaskDraft["category"];
export const categoryNames = {
  孩子: "孩子成长", 家务: "家务日常", 采购: "家庭采购", 出游: "休闲出游", 其他: "其他",
} satisfies Record<Category, string>;

export const categoryColors = {
  家务: "#3e9b7d", 采购: "#db9145", 孩子: "#916dcf", 出游: "#538bcf", 其他: "#9297a8",
} satisfies Record<Category, string>;

export const roleLabels = {
  owner: "所有者",
  member: "普通成员",
} satisfies Record<FamilyRole, string>;

export function avatarInitial(name: string) {
  return Array.from(name.trim())[0] ?? "";
}

export function createMemberLabel(members: readonly FamilyMemberSummary[]) {
  const counts = new Map<string, number>();

  for (const { displayName } of members) {
    counts.set(displayName, (counts.get(displayName) ?? 0) + 1);
  }

  return function label({ displayName, memberId }: FamilyMemberSummary) {
    return (counts.get(displayName) ?? 0) > 1 ? `${displayName} · ${memberId.slice(0, 8)}` : displayName;
  };
}
