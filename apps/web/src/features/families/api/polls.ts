import type { FamilyId } from "@dayweave/contracts/identifiers";
import { familyPollSchema, type CreatePoll, type PollChange, type PollSchedule } from "@dayweave/contracts/polls";
import { request } from "@/lib/http/client";

export function pollApi(token: string, familyId: FamilyId) {
  const path = `families/${familyId}/polls`;

  return {
    async list() {
      return familyPollSchema.array().parse(await request(path, "GET", undefined, token));
    },

    async create(draft: CreatePoll) {
      return familyPollSchema.parse(await request(path, "POST", draft, token));
    },

    async schedule(id: string, draft: PollSchedule) {
      return familyPollSchema.parse(await request(`${path}/${id}/task`, "POST", draft, token));
    },

    async change(id: string, change: PollChange) {
      return familyPollSchema.parse(await request(`${path}/${id}`, "PATCH", change, token));
    },
  };
}
