import type { FamilyId, MemberId, InvitationId } from './identifiers.js';

export type FamilyRole = 'owner' | 'member';

export interface AddUnlinkedMemberRequest {
  displayName: string;
}

export interface UpdateMemberDisplayNameRequest {
  displayName: string;
}

export interface FamilyMemberSummary {
  memberId: MemberId;
  displayName: string;
  role: FamilyRole;
  hasAccount: boolean;
}

export interface FamilySummary {
  familyId: FamilyId;
  name: string;
  memberId: MemberId;
  displayName: string;
  role: FamilyRole;
}

export interface CreateFamilyResponse {
  familyId: FamilyId;
  memberId: MemberId;
}

export interface FamilyInvitationSummary {
  invitationId: InvitationId;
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
  familyId: FamilyId;
  memberId: MemberId;
}
