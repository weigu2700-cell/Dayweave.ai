import { createSessionApi } from "@dayweave/api-client/session";
import { request } from "../../../lib/api/client.ts";

export type { Session } from "@dayweave/api-client/session";
export const { restore, sendCode, login, revokeSession } = createSessionApi(request);
