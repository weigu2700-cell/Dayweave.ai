import { useEffect, useEffectEvent, useState } from "react";
import { ZodError } from "zod";
import { ApiError } from "@/lib/http/client";
import { overview } from "../api/families";

type Overview = Awaited<ReturnType<typeof overview>>;

export function useWorkspace(token: string, onExpired: () => void) {
  const [data, setData] = useState<Overview>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const current = data?.current;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onExpired();
      else if (cause instanceof ApiError && cause.status === 404) {
        setData(undefined);
        setError("家庭或成员已不可访问，或邀请已失效，请刷新列表。");
      } else if (cause instanceof ApiError && cause.status === 403) {
        setData(undefined);
        setError("当前账号无权操作，请刷新列表核对权限。");
      } else if (cause instanceof ApiError && cause.status === 400) {
        setError("请检查输入内容，名称限 100 字，称呼限 50 字。");
      } else if (cause instanceof ZodError) setError("服务返回的数据异常，请刷新列表核对结果。");
      else setError("操作未确认，请刷新列表核对结果后再试。");
    } finally {
      setBusy(false);
    }
  }

  async function refresh(id?: string, completed?: string) {
    setData(undefined);
    try {
      setData(await overview(token, id));
    } catch (cause) {
      if (!completed || (cause instanceof ApiError && cause.status === 401)) throw cause;
      setError(`${completed}，但未能加载最新数据，请刷新列表。`);
    }
  }

  const loadFailed = useEffectEvent((cause: unknown) => {
    if (cause instanceof ApiError && cause.status === 401) onExpired();
    else setError("无法加载家庭，请刷新列表。");
  });

  useEffect(() => {
    let active = true;
    overview(token)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause) => {
        if (active) loadFailed(cause);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  return { data, current, busy, error, run, refresh };
}
