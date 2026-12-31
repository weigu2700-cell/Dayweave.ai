import { personalGoal, type GoalProgress, type NewGoal } from "@dayweave/contracts/personal-goals";
import { request } from "@/lib/http/client";

const path = "personal-goals";
export type GoalDraft = NewGoal | (GoalProgress & Pick<NewGoal, "goalId">);

export function getGoals(token: string) {
  return request(path, { token, schema: personalGoal.array() });
}

export function saveGoal(token: string, draft: GoalDraft) {
  if ("version" in draft) {
    const { goalId, version, completedMinutes } = draft;
    return request(path + "/" + goalId, {
      token, method: "PATCH", schema: personalGoal, body: { version, completedMinutes },
    });
  }

  return request(path, { token, method: "POST", schema: personalGoal, body: draft });
}
