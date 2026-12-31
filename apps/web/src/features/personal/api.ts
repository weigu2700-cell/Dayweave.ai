import { personalPlan, type NewPersonalPlan } from "@dayweave/contracts/personal-plans";
import { request } from "@/lib/http/client";

const path = "personal-plans";

export async function getPlans(token: string) {
  return personalPlan.array().parse(await request(path, "GET", undefined, token));
}

export async function addPlan(token: string, draft: NewPersonalPlan) {
  return personalPlan.parse(await request(path, "POST", draft, token));
}

export async function setCompleted(token: string, id: string, completed: boolean) {
  return personalPlan.parse(await request(path + "/" + id, "PATCH", { completed }, token));
}
