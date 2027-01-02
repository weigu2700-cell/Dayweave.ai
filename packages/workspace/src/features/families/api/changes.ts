import { familyChangeSchema } from "@dayweave/contracts";
import type { FamilyId } from "@dayweave/contracts/identifiers";
import { needsFamilyAccessCheck } from "./access";
import { type ApiError, request } from "@/lib/api/client";

export function watchChanges(token: string, familyId: FamilyId, subscribed: { current: boolean }, refresh: () => void, deny: (error: ApiError) => Promise<void>) {
  let pending: AbortController | undefined;
  let retry: number | undefined;
  let cursor: string | undefined;

  async function watch(signal: AbortSignal) {
    while (!signal.aborted) {
      try {
        const query = cursor ? "?after=" + cursor : "";
        const { revision } = await request("families/" + familyId + "/changes" + query, {
          token, signal, timeoutMs: 25_000, schema: familyChangeSchema,
        });

        if (!signal.aborted && cursor !== revision) {
          // 第一次拿到游标也重读，覆盖首屏请求和订阅建立之间的窗口。
          subscribed.current = true;
          cursor = revision;
          refresh();
        }
      } catch (error) {
        if (signal.aborted) {
          return;
        }

        if (needsFamilyAccessCheck(error)) {
          // 仅首次 404 可能来自没有通知接口的旧服务端。
          if (subscribed.current || error.status !== 404) {
            await deny(error);
          }

          return;
        }

        retry = window.setTimeout(reconnect, 3000);
        return;
      }
    }
  }

  function stop() {
    pending?.abort();
    window.clearTimeout(retry);
  }

  function reconnect() {
    stop();

    if (!document.hidden && navigator.onLine) {
      pending = new AbortController();
      void watch(pending.signal);
    }
  }

  const scope = new AbortController();
  document.addEventListener("visibilitychange", reconnect, { signal: scope.signal });
  window.addEventListener("online", reconnect, { signal: scope.signal });
  window.addEventListener("offline", stop, { signal: scope.signal });
  reconnect();

  return () => {
    scope.abort();
    stop();
  };
}
