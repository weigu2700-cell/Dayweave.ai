import { z } from 'zod';
import {
  familyIdSchema,
  invitationIdSchema,
  memberIdSchema,
} from '@dayweave/contracts/identifiers';
import { shortText, validName } from '@dayweave/contracts/text';

export const familyRevisionSchema = z.uuid();
export const familyChangeSchema = z.strictObject({ revision: familyRevisionSchema });

const memberDisplayName = validName.regex(/^[\s\S]{1,50}$/u);

const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const createFamilyRequestSchema = z.strictObject({
  name: shortText,
  displayName: memberDisplayName,
});
export const addUnlinkedMemberRequestSchema = z.strictObject({
  displayName: memberDisplayName,
});
export const updateMemberDisplayNameRequestSchema =
  addUnlinkedMemberRequestSchema;
export const acceptFamilyInvitationRequestSchema =
  addUnlinkedMemberRequestSchema.extend({ token });

export const familyRoleSchema = z.enum(['owner', 'member']);
export const createFamilyResponseSchema = z.strictObject({
  familyId: familyIdSchema,
  memberId: memberIdSchema,
});
export const acceptFamilyInvitationResponseSchema = createFamilyResponseSchema;

// 查询保留历史名称，写入时才应用新长度上限和去空白规则。
export const familySummarySchema = createFamilyResponseSchema.extend({
  name: z.string().min(1),
  displayName: z.string().min(1),
  role: familyRoleSchema,
});
export const familyMemberSummarySchema = z.strictObject({
  memberId: memberIdSchema,
  displayName: z.string().min(1),
  role: familyRoleSchema,
  hasAccount: z.boolean(),
});

const timestamp = z.iso.datetime({ offset: true });
export const familyInvitationSummarySchema = z.strictObject({
  invitationId: invitationIdSchema,
  createdAt: timestamp,
  expiresAt: timestamp,
});
export const createFamilyInvitationResponseSchema =
  familyInvitationSummarySchema.extend({ token });

export type FamilyRole = z.infer<typeof familyRoleSchema>;
export type CreateFamilyRequest = z.infer<typeof createFamilyRequestSchema>;
export type CreateFamilyResponse = z.infer<typeof createFamilyResponseSchema>;
export type FamilySummary = z.infer<typeof familySummarySchema>;
export type AddUnlinkedMemberRequest = z.infer<
  typeof addUnlinkedMemberRequestSchema
>;
export type UpdateMemberDisplayNameRequest = z.infer<
  typeof updateMemberDisplayNameRequestSchema
>;
export type FamilyMemberSummary = z.infer<typeof familyMemberSummarySchema>;
export type FamilyInvitationSummary = z.infer<
  typeof familyInvitationSummarySchema
>;
export type CreateFamilyInvitationResponse = z.infer<
  typeof createFamilyInvitationResponseSchema
>;
export type AcceptFamilyInvitationRequest = z.infer<
  typeof acceptFamilyInvitationRequestSchema
>;
export type AcceptFamilyInvitationResponse = z.infer<
  typeof acceptFamilyInvitationResponseSchema
>;
