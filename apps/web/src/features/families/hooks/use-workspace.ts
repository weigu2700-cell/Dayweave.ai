import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useTransition } from "react";
import { ZodError } from "zod";
import { routes } from "@/config/routes";
import { ApiError } from "@/lib/http/client";
import { usePendingCompletion } from "../navigation/pending-completion";
import { overview } from "../api/families";

type Overview = Awaited<ReturnType<typeof overview>>;

export function useWorkspace(
  token: string,
  onExpired: () => void,
  familyId: string | undefined,
  withMembers: boolean,
) {
  const router = useRouter();
  const pathname = usePathname();
  const completionRef = usePendingCompletion();
  const active = useRef(false);
  const [navigating, navigate] = useTransition();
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
      if (cause instanceof ApiError && cause.status === 401) {
        onExpired();
      } else if (cause instanceof ApiError && cause.status === 404) {
        setData(undefined);
        setError("家庭或成员已不可访问，或邀请已失效，请刷新列表。");
      } else if (cause instanceof ApiError && cause.status === 403) {
        setData(undefined);
        setError("当前账号无权操作，请刷新列表核对权限。");
      } else if (cause instanceof ApiError && cause.status === 409) {
        setError("内容已更新，请刷新后核对再修改。");
      } else if (cause instanceof ApiError && cause.status === 400) {
        setError("请检查输入内容，名称限 100 字，称呼限 50 字。");
      } else if (cause instanceof ZodError) {
        setError("服务返回的数据异常，请刷新列表核对结果。");
      } else {
        setError("操作未确认，请刷新列表核对结果后再试。");
      }
    } finally {
      setBusy(false);
    }
  }

  async function refresh(id?: string, completed?: string) {
    // 已切走的页面即使写入成功，也不能把用户带回原家庭。
    if (!active.current) {
      return;
    }

    setData(undefined);

    if (id !== familyId) {
      const destination = id ? routes.family(id) : routes.families;
      completionRef.current = completed ? { destination, message: completed } : null;
      navigate(() => router.replace(destination));
      return;
    }

    try {
      setData(await overview(token, id, withMembers));
    } catch (cause) {
      if (!completed || (cause instanceof ApiError && cause.status === 401)) {
        throw cause;
      }

      setError(`${completed}，但未能加载最新数据，请刷新列表。`);
    }
  }

  const expireSession = useEffectEvent(onExpired);

  useLayoutEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const notice = completionRef.current;
    const completed = notice?.destination === pathname ? notice.message : null;

    async function load() {
      try {
        const result = await overview(token, familyId, withMembers);

        if (!cancelled) {
          setData(result);
        }
      } catch (cause) {
        // 身份失效属于发起请求的会话，即使页面已经切换也要处理。
        if (cause instanceof ApiError && cause.status === 401) {
          expireSession();
        } else if (cancelled) {
          return;
        } else if (completed) {
          setError(`${completed}，但未能加载最新数据，请刷新列表。`);
        } else if (cause instanceof ApiError && cause.status === 404) {
          setError("此家庭已不可访问。");
        } else {
          setError("无法加载家庭，请刷新列表。");
        }
      } finally {
        if (!cancelled) {
          if (completionRef.current === notice) {
            completionRef.current = null;
          }

          setBusy(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [token, familyId, withMembers, completionRef, pathname]);

  return { data, current, busy: busy || navigating, error, run, refresh };
}
