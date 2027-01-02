import type { FamilyId } from "@dayweave/contracts/identifiers";
import { familyPollSchema, type CreatePoll, type PollChange, type PollSchedule } from "@dayweave/contracts/polls";
import type { ApiRequest } from "./client.ts";

export function createPollApi(request: ApiRequest, token: string, familyId: FamilyId) {
  const path = `families/${familyId}/polls`;

  return {
    list() {
      return request(path, { token, schema: familyPollSchema.array() });
    },

    create(draft: CreatePoll) {
      return request(path, { token, method: "POST", body: draft, schema: familyPollSchema });
    },

    schedule(id: string, draft: PollSchedule) {
      return request(`${path}/${id}/task`, { token, method: "POST", body: draft, schema: familyPollSchema });
    },

    change(id: string, change: PollChange) {
      return request(`${path}/${id}`, { token, method: "PATCH", body: change, schema: familyPollSchema });
    },
  };
}
