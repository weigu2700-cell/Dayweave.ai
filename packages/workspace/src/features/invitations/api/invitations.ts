import { createInvitationApi, acceptInvitation } from "@dayweave/api-client/invitations";
import { request } from "../../../lib/api/client.ts";

export const invitationApi = createInvitationApi.bind(null, request);

export async function joinFamily(token: string, form: FormData) {
  return acceptInvitation(request, token, Object.fromEntries(form));
}
