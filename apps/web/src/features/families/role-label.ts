import type { FamilySummary } from "@dayweave/contracts";

export const roleLabel = (family: FamilySummary) =>
  family.role === "owner" ? "所有者" : "普通成员";
