import { createRequest } from "@dayweave/api-client";
import { localApi } from "../../config/localHttp.ts";

export { ApiError } from "@dayweave/api-client";

// 只在宿主绑定固定地址，不能让页面参数替换凭据接收端。
export const request = createRequest((path, init) => fetch(localApi + path, init));
