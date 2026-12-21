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

export interface FamilyInvitationSummary {
  invitationId: string;
  createdAt: string;
  expiresAt: string;
}

export interface CreateFamilyInvitationResponse extends FamilyInvitationSummary {
  token: string;
}

export interface AcceptFamilyInvitationRequest {
  token: string;
  displayName: string;
}

export interface AcceptFamilyInvitationResponse {
  familyId: string;
  memberId: string;
}
