export type FamilyRole = 'owner' | 'member';

export interface AddUnlinkedMemberRequest {
  displayName: string;
}

export interface UpdateMemberDisplayNameRequest {
  displayName: string;
}

export interface FamilyMemberSummary {
  memberId: string;
  displayName: string;
  role: FamilyRole;
  hasAccount: boolean;
}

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
