import type { FamilyMemberSummary, FamilySummary } from "@dayweave/contracts";

export function permissions(family: FamilySummary, member: FamilyMemberSummary) {
  const self = family.memberId === member.memberId;
  const owner = family.role === "owner";
  return {
    self,
    rename: self || (owner && !member.hasAccount),
    remove: owner && member.role === "member" && !self,
  };
}
