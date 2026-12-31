import {
  acceptFamilyInvitationRequestSchema,
  acceptFamilyInvitationResponseSchema,
  createFamilyInvitationResponseSchema,
  familyInvitationSummarySchema,
} from "@dayweave/contracts";
import { ApiError, request } from "../../../lib/http/client.ts";

export function invitationApi(token: string, familyId: string) {
  const path = `families/${familyId}/invitations`;
  return {
    async list() {
      const data = await request(path, "GET", undefined, token);
      return familyInvitationSummarySchema.array().parse(data);
    },

    async create() {
      const data = await request(path, "POST", undefined, token);
      return createFamilyInvitationResponseSchema.parse(data);
    },

    revoke: (id: string) => request(`${path}/${id}`, "DELETE", undefined, token),
  };
}

export async function joinFamily(token: string, form: FormData) {
  const body = acceptFamilyInvitationRequestSchema.safeParse(Object.fromEntries(form));

  if (!body.success) {
    throw new ApiError(400);
  }

  const data = await request("family-invitations/accept", "POST", body.data, token);
  return acceptFamilyInvitationResponseSchema.parse(data).familyId;
}
