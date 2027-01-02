import { needsFamilyAccessCheck } from "./access.ts";
import { taskAdjustmentRequestSchema, taskAdjustmentSchema, taskTrashChangeSchema, trashedTaskSchema } from "@dayweave/contracts";
import { familyTaskSchema, generatedTaskDraftSchema, generateTaskDraftRequestSchema, type CreateTaskRequest, type TaskChange } from "@dayweave/contracts";
import { taskHandoffSchema, type TaskHandoff, weeklyTimeSchema, type WeeklyTimeChange } from "@dayweave/contracts";
import type { FamilyId } from "@dayweave/contracts/identifiers";
import type { ApiRequest } from "./client.ts";

export function createTaskApi(request: ApiRequest, token: string, familyId: FamilyId) {
  const path = `families/${familyId}/tasks`;
  const drafts = "families/" + familyId + "/task-drafts";
  return {
    list(signal?: AbortSignal) {
      return request(path, { token, signal, schema: familyTaskSchema.array() });
    },

    trash() {
      return request(path + "/trash", { token, schema: trashedTaskSchema.array() });
    },

    async move(taskId: string, version: number, trashed: boolean) {
      const body = taskTrashChangeSchema.parse({ version, trashed });
      return request(path + "/" + taskId + "/trash", { token, method: "PATCH", body, schema: familyTaskSchema });
    },

    async generate(text: string, today: string) {
      const input = generateTaskDraftRequestSchema.safeParse({ text, today });

      if (!input.success) {
        return;
      }

      try {
        return await request(drafts, { token, method: "POST", body: input.data, schema: generatedTaskDraftSchema });
      } catch (error) {
        if (needsFamilyAccessCheck(error)) {
          throw error;
        }

        return undefined;
      }
    },

    async adjust(text: string, today: string) {
      const input = taskAdjustmentRequestSchema.parse({ kind: "adjust", text, today });
      return request(drafts, { token, method: "POST", body: input, schema: taskAdjustmentSchema });
    },

    async create(draft: CreateTaskRequest) {
      const options = { token, method: "POST", body: draft } as const;

      if (!draft.weeklyCount) {
        return [await request(path, { ...options, schema: familyTaskSchema })];
      }

      const count = draft.weeklyCount;
      const tasks = await request(path, { ...options, schema: familyTaskSchema.array().length(count) });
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
      return request(path + "/" + taskId + "/handoff", { token, method: "PATCH", body, schema: familyTaskSchema });
    },

    async retime(changes: WeeklyTimeChange) {
      const body = weeklyTimeSchema.parse(changes);
      const saved = await request(path + "/weekly-time", {
        token, method: "PATCH", body, schema: familyTaskSchema.array().length(body.length),
      });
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

    setStep(taskId: string, stepId: string, done: boolean) {
      return request(`${path}/${taskId}/steps/${stepId}`, {
        token, method: "PATCH", body: { done }, schema: familyTaskSchema,
      });
    },

    update(taskId: string, change: TaskChange) {
      return request(`${path}/${taskId}`, { token, method: "PATCH", body: change, schema: familyTaskSchema });
    },
  };
}
