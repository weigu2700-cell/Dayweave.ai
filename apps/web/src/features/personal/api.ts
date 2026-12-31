import {
  personalPlan, planSharing, trashedPlan,
  type NewPersonalPlan, type ChangePersonalPlan, type ShareChange,
} from "@dayweave/contracts/personal-plans";
import { request } from "@/lib/http/client";

const path = "personal-plans";

export async function getPlans(token: string) {
  return planSharing.parse(await request("plan-shares", "GET", undefined, token));
}

export async function sharePlan(token: string, input: ShareChange) {
  return personalPlan.parse(await request("plan-shares", "PATCH", input, token));
}

export async function getTrash(token: string) {
  // 从请求开始计时，避免设备时钟偏差和慢响应延长显示期限。
  const start = performance.now();
  const items = trashedPlan.array().parse(await request(path + "/trash", "GET", undefined, token));
  return items.map((item) => ({ ...item, deadline: start + item.remainingMs }));
}

export async function addPlan(token: string, draft: NewPersonalPlan) {
  return personalPlan.parse(await request(path, "POST", draft, token));
}

export async function changePlan(token: string, id: string, change: ChangePersonalPlan) {
  return personalPlan.parse(await request(path + "/" + id, "PATCH", change, token));
}
