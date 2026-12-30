import { familyTaskSchema, generatedTaskDraftSchema, generateTaskDraftRequestSchema, type CreateTask, type TaskChange } from "@dayweave/contracts";
import type { FamilyId, MemberId } from "@dayweave/contracts/identifiers";
import { ApiError, request } from "@/lib/http/client";

export function taskApi(token: string, familyId: FamilyId) {
  const path = `families/${familyId}/tasks`;
  return {
    async list() {
      return familyTaskSchema.array().parse(await request(path, "GET", undefined, token));
    },

    async generate(text: string, today: string) {
      const input = generateTaskDraftRequestSchema.safeParse({ text, today });

      if (!input.success) {
        return;
      }

      try {
        const result = await request(`families/${familyId}/task-drafts`, "POST", input.data, token);
        return generatedTaskDraftSchema.safeParse(result).data;
      } catch (error) {
        if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
          throw error;
        }

        return undefined;
      }
    },

    async create(draft: CreateTask) {
      return familyTaskSchema.parse(await request(path, "POST", draft, token));
    },

    async setStep(taskId: string, index: number, done: boolean) {
      const data = await request(`${path}/${taskId}/steps/${index}`, "PATCH", { done }, token);
      return familyTaskSchema.parse(data);
    },

    async assign(taskId: string, assigneeId: MemberId | null, version: number) {
      const data = await request(`${path}/${taskId}/assignee`, "PATCH", { assigneeId, version }, token);
      return familyTaskSchema.parse(data);
    },

    async update(taskId: string, change: TaskChange) {
      const data = await request(`${path}/${taskId}`, "PATCH", change, token);
      return familyTaskSchema.parse(data);
    },
  };
}
