import { taskAdjustmentRequestSchema, taskAdjustmentSchema, taskTrashChangeSchema, trashedTaskSchema } from "@dayweave/contracts";
import { familyTaskSchema, generatedTaskDraftSchema, generateTaskDraftRequestSchema, type CreateTaskRequest, type TaskChange } from "@dayweave/contracts";
import { taskHandoffSchema, type TaskHandoff, weeklyTimeSchema, type WeeklyTimeChange } from "@dayweave/contracts";
import type { FamilyId } from "@dayweave/contracts/identifiers";
import { ApiError, request } from "@/lib/http/client";

export function taskApi(token: string, familyId: FamilyId) {
  const path = `families/${familyId}/tasks`;
  const drafts = "families/" + familyId + "/task-drafts";
  return {
    async list() {
      return familyTaskSchema.array().parse(await request(path, "GET", undefined, token));
    },

    async trash() {
      return trashedTaskSchema.array().parse(await request(path + "/trash", "GET", undefined, token));
    },

    async move(taskId: string, version: number, trashed: boolean) {
      const body = taskTrashChangeSchema.parse({ version, trashed });
      return familyTaskSchema.parse(await request(path + "/" + taskId + "/trash", "PATCH", body, token));
    },

    async generate(text: string, today: string) {
      const input = generateTaskDraftRequestSchema.safeParse({ text, today });

      if (!input.success) {
        return;
      }

      try {
        const result = await request(drafts, "POST", input.data, token);
        return generatedTaskDraftSchema.safeParse(result).data;
      } catch (error) {
        if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
          throw error;
        }

        return undefined;
      }
    },

    async adjust(text: string, today: string) {
      const input = taskAdjustmentRequestSchema.parse({ kind: "adjust", text, today });
      return taskAdjustmentSchema.parse(await request(drafts, "POST", input, token));
    },

    async create(draft: CreateTaskRequest) {
      const response = await request(path, "POST", draft, token);

      if (!draft.weeklyCount) {
        return [familyTaskSchema.parse(response)];
      }

      const count = draft.weeklyCount;
      const tasks = familyTaskSchema.array().length(count).parse(response);
      const seriesId = tasks[0].weekly?.seriesId;

      if (!tasks.every(({ weekly }, i) =>
        weekly && weekly.seriesId === seriesId && weekly.count === count && weekly.index === i + 1
      )) {
        throw new Error("Invalid weekly task response");
      }

      return tasks;
    },

    async handoff(taskId: string, change: TaskHandoff) {
      const body = taskHandoffSchema.parse(change);
      const data = await request(path + "/" + taskId + "/handoff", "PATCH", body, token);
      return familyTaskSchema.parse(data);
    },

    async retime(changes: WeeklyTimeChange) {
      const body = weeklyTimeSchema.parse(changes);
      const data = await request(path + "/weekly-time", "PATCH", body, token);
      const saved = familyTaskSchema.array().length(body.length).parse(data);
      const byId = new Map(saved.map((task) => [task.taskId, task]));
      const seriesId = saved[0].weekly?.seriesId;

      for (const { taskId, version, time } of body) {
        const task = byId.get(taskId);

        if (!task?.weekly || task.weekly.seriesId !== seriesId || task.version !== version + 1 || task.time !== time) {
          throw new Error("Invalid weekly time response");
        }
      }

      return byId;
    },

    async setStep(taskId: string, stepId: string, done: boolean) {
      const data = await request(`${path}/${taskId}/steps/${stepId}`, "PATCH", { done }, token);
      return familyTaskSchema.parse(data);
    },

    async update(taskId: string, change: TaskChange) {
      const data = await request(`${path}/${taskId}`, "PATCH", change, token);
      return familyTaskSchema.parse(data);
    },
  };
}
