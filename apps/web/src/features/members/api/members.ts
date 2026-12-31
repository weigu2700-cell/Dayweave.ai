import {
  addUnlinkedMemberRequestSchema,
  familyMemberSummarySchema,
  updateMemberDisplayNameRequestSchema,
  type FamilySummary,
} from "@dayweave/contracts";
import { ApiError, request } from "../../../lib/http/client.ts";

export function memberApi(token: string, family: FamilySummary) {
  const path = `families/${family.familyId}/members`;
  return {
    async list() {
      const data = await request(path, "GET", undefined, token);
      return familyMemberSummarySchema.array().parse(data);
    },

    async add(displayName: string) {
      const body = addUnlinkedMemberRequestSchema.safeParse({ displayName });

      if (!body.success) {
        throw new ApiError(400);
      }

      return familyMemberSummarySchema.parse(await request(path, "POST", body.data, token));
    },

    async rename(id: string, displayName: string) {
      const body = updateMemberDisplayNameRequestSchema.safeParse({ displayName });

      if (!body.success) {
        throw new ApiError(400);
      }

      const data = await request(`${path}/${id}`, "PATCH", body.data, token);
      return familyMemberSummarySchema.parse(data);
    },

    remove: (id: string) => request(`${path}/${id}`, "DELETE", undefined, token),
    leave: () => request(`${path}/${family.memberId}/leave`, "POST", undefined, token),
  };
}
