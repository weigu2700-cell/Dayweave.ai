import { createPlanApi } from "@dayweave/api-client/plans";
import { request } from "@/lib/api/client";

const plans = createPlanApi(request);
export const { getPlans, sharePlan, addPlan, changePlan } = plans;

export async function getTrash(token: string) {
  // 从请求开始计时，避免设备时钟偏差和慢响应延长显示期限。
  const start = performance.now();
  const items = await plans.getTrash(token);
  return items.map((item) => ({ ...item, deadline: start + item.remainingMs }));
}
