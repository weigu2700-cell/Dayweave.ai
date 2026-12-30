import { familyTaskSchema, generateTaskDraftRequestSchema, taskDraftSchema, type TaskDraft } from "@dayweave/contracts";
import type { FamilyId } from "@dayweave/contracts/identifiers";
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
        return taskDraftSchema.safeParse(result).data;
      } catch (error) {
        if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
          throw error;
        }

        return undefined;
      }
    },

    async create(draft: TaskDraft) {
      return familyTaskSchema.parse(await request(path, "POST", draft, token));
    },

    async setCompleted(taskId: string, completed: boolean) {
      const data = await request(`${path}/${taskId}`, "PATCH", { completed }, token);
      return familyTaskSchema.parse(data);
    },
  };
}
