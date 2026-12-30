import {
  createFamilyRequestSchema,
  createFamilyResponseSchema,
  familySummarySchema,
} from "@dayweave/contracts";
import { familyIdSchema } from "@dayweave/contracts/identifiers";
import { memberApi } from "../../members/api/members.ts";
import { ApiError, request } from "../../../lib/http/client.ts";

export async function overview(token: string, selected?: string, withMembers = false) {
  const route = familyIdSchema.optional().safeParse(selected);

  if (!route.success) {
    throw new ApiError(404);
  }

  const list = familySummarySchema
    .array()
    .parse(await request("families", "GET", undefined, token));
  const id = route.data ?? list[0]?.familyId;

  if (id && !list.some((family) => family.familyId === id)) {
    throw new ApiError(404);
  }

  if (!id) {
    return { list, current: null, members: [] };
  }

  const data = await request(`families/${id}`, "GET", undefined, token);
  const current = familySummarySchema.parse(data);

  if (current.familyId !== id) {
    throw new Error("家庭信息不一致");
  }

  const members = withMembers ? await memberApi(token, current).list() : [];

  // 两次请求之间退出再加入会更换成员 ID，不能把名单首位误认成本人。
  if (withMembers && !members.some((member) => member.memberId === current.memberId)) {
    throw new Error("家庭成员身份已变化");
  }

  return { list, current, members };
}

export async function createFamily(token: string, form: FormData) {
  const body = createFamilyRequestSchema.safeParse(Object.fromEntries(form));

  if (!body.success) {
    throw new ApiError(400);
  }

  const data = await request("families", "POST", body.data, token);
  return createFamilyResponseSchema.parse(data).familyId;
}
