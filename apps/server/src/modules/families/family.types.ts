import type { familyMembers } from '../../database/schema/families.js';

export type FamilyRole = typeof familyMembers.$inferSelect.role;

export type FamilySummary = {
  familyId: string;
  name: string;
  memberId: string;
  displayName: string;
  role: FamilyRole;
};
