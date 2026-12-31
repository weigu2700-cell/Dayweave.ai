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
    list() {
      return request(path, { token, schema: familyInvitationSummarySchema.array() });
    },

    create() {
      return request(path, { token, method: "POST", schema: createFamilyInvitationResponseSchema });
    },

    revoke: (id: string) => request(`${path}/${id}`, { token, method: "DELETE" }),
  };
}

export async function joinFamily(token: string, form: FormData) {
  const body = acceptFamilyInvitationRequestSchema.safeParse(Object.fromEntries(form));

  if (!body.success) {
    throw new ApiError(400);
  }

  const accepted = await request("family-invitations/accept", {
    token, method: "POST", body: body.data, schema: acceptFamilyInvitationResponseSchema,
  });
  return accepted.familyId;
}
