import { createMemberApi } from "@dayweave/api-client/members";
import { request } from "../../../lib/api/client.ts";

export const memberApi = createMemberApi.bind(null, request);
