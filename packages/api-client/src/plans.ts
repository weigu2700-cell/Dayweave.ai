import {
  personalPlan, planSharing, trashedPlan,
  type NewPersonalPlan, type ChangePersonalPlan, type ShareChange,
} from "@dayweave/contracts/personal-plans";
import type { ApiRequest } from "./client.ts";

const path = "personal-plans";

export function createPlanApi(request: ApiRequest) {
  function getPlans(token: string) {
    return request("plan-shares", { token, schema: planSharing });
  }

  function sharePlan(token: string, input: ShareChange) {
    return request("plan-shares", { token, method: "PATCH", body: input, schema: personalPlan });
  }

  function getTrash(token: string) {
    return request(path + "/trash", { token, schema: trashedPlan.array() });
  }

  function addPlan(token: string, draft: NewPersonalPlan) {
    return request(path, { token, method: "POST", body: draft, schema: personalPlan });
  }

  function changePlan(token: string, id: string, change: ChangePersonalPlan) {
    return request(path + "/" + id, { token, method: "PATCH", body: change, schema: personalPlan });
  }

  return { getPlans, sharePlan, addPlan, changePlan, getTrash };
}
