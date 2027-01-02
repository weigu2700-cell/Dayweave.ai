import { personalGoal, type GoalProgress, type NewGoal } from "@dayweave/contracts/personal-goals";
import type { ApiRequest } from "./client.ts";

const path = "personal-goals";
export type GoalDraft = NewGoal | (GoalProgress & Pick<NewGoal, "goalId">);

export function createGoalApi(request: ApiRequest) {
  function getGoals(token: string) {
    return request(path, { token, schema: personalGoal.array() });
  }

  function saveGoal(token: string, draft: GoalDraft) {
    if ("version" in draft) {
      const { goalId, version, completedMinutes } = draft;
      return request(path + "/" + goalId, {
        token, method: "PATCH", schema: personalGoal, body: { version, completedMinutes },
      });
    }

    return request(path, { token, method: "POST", schema: personalGoal, body: draft });
  }

  return { getGoals, saveGoal };
}
