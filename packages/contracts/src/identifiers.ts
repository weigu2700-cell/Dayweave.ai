import { z } from 'zod';

export const userIdSchema = z.uuid().toLowerCase().brand<'UserId'>();
export const familyIdSchema = z.uuid().toLowerCase().brand<'FamilyId'>();
export const memberIdSchema = z.uuid().toLowerCase().brand<'MemberId'>();
export const invitationIdSchema = z.uuid().toLowerCase().brand<'InvitationId'>();

export type UserId = z.infer<typeof userIdSchema>;
export type FamilyId = z.infer<typeof familyIdSchema>;
export type MemberId = z.infer<typeof memberIdSchema>;
export type InvitationId = z.infer<typeof invitationIdSchema>;
