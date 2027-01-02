import { createPollApi } from "@dayweave/api-client/polls";
import { request } from "@/lib/api/client";

export const pollApi = createPollApi.bind(null, request);
