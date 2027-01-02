import {
  addUnlinkedMemberRequestSchema,
  familyMemberSummarySchema,
  updateMemberDisplayNameRequestSchema,
  type FamilySummary,
} from "@dayweave/contracts";
import type { FamilyId } from "@dayweave/contracts/identifiers";
import { ApiError, type ApiRequest } from "./client.ts";

export function listMembers(request: ApiRequest, token: string, id: FamilyId) {
  return request(`families/${id}/members`, { token, schema: familyMemberSummarySchema.array() });
}

export function createMemberApi(request: ApiRequest, token: string, family: FamilySummary) {
  const path = `families/${family.familyId}/members`;
  return {
    list() {
      return listMembers(request, token, family.familyId);
    },

    async add(displayName: string) {
      const body = addUnlinkedMemberRequestSchema.safeParse({ displayName });

      if (!body.success) {
        throw new ApiError(400);
      }

      return request(path, { token, method: "POST", body: body.data, schema: familyMemberSummarySchema });
    },

    async rename(id: string, displayName: string) {
      const body = updateMemberDisplayNameRequestSchema.safeParse({ displayName });

      if (!body.success) {
        throw new ApiError(400);
      }

      return request(`${path}/${id}`, {
        token, method: "PATCH", body: body.data, schema: familyMemberSummarySchema,
      });
    },

    remove: (id: string) => request(`${path}/${id}`, { method: "DELETE", token }),
    leave: () => request(`${path}/${family.memberId}/leave`, { method: "POST", token }),
  };
}
