import {
  familyChangeSchema,
  createFamilyRequestSchema,
  createFamilyResponseSchema,
  familySummarySchema,
} from "@dayweave/contracts";
import { familyIdSchema, type FamilyId } from "@dayweave/contracts/identifiers";
import { listMembers } from "./members.ts";
import { ApiError, type ApiRequest } from "./client.ts";

export function createFamilyApi(request: ApiRequest) {
  async function overview(token: string, selected?: string, withMembers = false) {
    const route = familyIdSchema.optional().safeParse(selected);

    if (!route.success) {
      throw new ApiError(404);
    }

    const list = await request("families", { token, schema: familySummarySchema.array() });
    const id = route.data ?? list[0]?.familyId;

    if (id && !list.some((family) => family.familyId === id)) {
      throw new ApiError(404);
    }

    if (!id) {
      return { list, current: null, members: [] };
    }

    const current = await request(`families/${id}`, { token, schema: familySummarySchema });

    if (current.familyId !== id) {
      throw new Error("家庭信息不一致");
    }

    const members = withMembers ? await listMembers(request, token, current.familyId) : [];

    // 两次请求之间退出再加入会更换成员 ID，不能把名单首位误认成本人。
    if (withMembers && !members.some((member) => member.memberId === current.memberId)) {
      throw new Error("家庭成员身份已变化");
    }

    return { list, current, members };
  }

  async function createFamily(token: string, input: unknown) {
    const body = createFamilyRequestSchema.safeParse(input);

    if (!body.success) {
      throw new ApiError(400);
    }

    const created = await request("families", {
      token,
      method: "POST",
      body: body.data,
      schema: createFamilyResponseSchema,
    });
    return created.familyId;
  }

  function readChanges(token: string, id: FamilyId, cursor: string | undefined, signal: AbortSignal) {
    const query = cursor ? "?after=" + encodeURIComponent(cursor) : "";
    return request("families/" + id + "/changes" + query, {
      token, signal, timeoutMs: 25_000, schema: familyChangeSchema,
    });
  }

  return { overview, createFamily, readChanges };
}
