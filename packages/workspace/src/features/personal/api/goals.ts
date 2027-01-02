import { createGoalApi } from "@dayweave/api-client/goals";
import { request } from "@/lib/api/client";

export type { GoalDraft } from "@dayweave/api-client/goals";
export const { getGoals, saveGoal } = createGoalApi(request);
