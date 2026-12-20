export type FamilyRole = 'owner' | 'member';

export interface FamilySummary {
  familyId: string;
  name: string;
  memberId: string;
  displayName: string;
  role: FamilyRole;
}

export interface CreateFamilyResponse {
  familyId: string;
  memberId: string;
}
