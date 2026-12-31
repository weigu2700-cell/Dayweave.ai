import {
  personalPlan, planSharing, trashedPlan,
  type NewPersonalPlan, type ChangePersonalPlan, type ShareChange,
} from "@dayweave/contracts/personal-plans";
import { request } from "@/lib/http/client";

const path = "personal-plans";

export function getPlans(token: string) {
  return request("plan-shares", { token, schema: planSharing });
}

export function sharePlan(token: string, input: ShareChange) {
  return request("plan-shares", { token, method: "PATCH", body: input, schema: personalPlan });
}

export async function getTrash(token: string) {
  // 从请求开始计时，避免设备时钟偏差和慢响应延长显示期限。
  const start = performance.now();
  const items = await request(path + "/trash", { token, schema: trashedPlan.array() });
  return items.map((item) => ({ ...item, deadline: start + item.remainingMs }));
}

export function addPlan(token: string, draft: NewPersonalPlan) {
  return request(path, { token, method: "POST", body: draft, schema: personalPlan });
}

export function changePlan(token: string, id: string, change: ChangePersonalPlan) {
  return request(path + "/" + id, { token, method: "PATCH", body: change, schema: personalPlan });
}
