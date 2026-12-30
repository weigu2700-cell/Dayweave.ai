import {
  createFamilyRequestSchema,
  createFamilyResponseSchema,
  familySummarySchema,
  type FamilySummary,
} from "@dayweave/contracts";
import { ApiError, request } from "./api.ts";

export async function overview(token: string, selected?: string) {
  const list = familySummarySchema
    .array()
    .parse(await request("families", "GET", undefined, token));
  const id = selected ?? list[0]?.familyId;
  if (!id) return { list, current: null };
  const data = await request(`families/${id}`, "GET", undefined, token);
  const current = familySummarySchema.parse(data);
  if (current.familyId !== id) throw new Error("家庭信息不一致");
  return { list, current };
}

export async function createFamily(token: string, form: FormData) {
  const body = createFamilyRequestSchema.safeParse(Object.fromEntries(form));
  if (!body.success) throw new ApiError(400);
  const data = await request("families", "POST", body.data, token);
  return createFamilyResponseSchema.parse(data).familyId;
}

export const roleLabel = (family: FamilySummary) =>
  family.role === "owner" ? "所有者" : "普通成员";
