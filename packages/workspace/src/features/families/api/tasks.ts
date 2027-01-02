import { createTaskApi } from "@dayweave/api-client/tasks";
import { request } from "@/lib/api/client";

export const taskApi = createTaskApi.bind(null, request);
