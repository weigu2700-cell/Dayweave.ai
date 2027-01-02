import { createFamilyApi } from "@dayweave/api-client/families";
import { request } from "../../../lib/api/client.ts";

const families = createFamilyApi(request);
export const { overview, readChanges } = families;

export async function createFamily(token: string, form: FormData) {
  return families.createFamily(token, Object.fromEntries(form));
}
