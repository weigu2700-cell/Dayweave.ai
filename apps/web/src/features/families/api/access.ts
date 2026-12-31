import { ApiError } from "../../../lib/http/client.ts";

// 只判断是否需要核对访问权。资源本身或负责人也可能已不存在，不能一律退出家庭。
export function needsFamilyAccessCheck(error: unknown): error is ApiError {
  return error instanceof ApiError && [401, 403, 404].includes(error.status);
}
