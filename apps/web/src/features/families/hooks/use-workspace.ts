import { useText } from "@/lib/i18n/language";
import type { Message } from "@/lib/i18n/messages";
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
  const { t } = useText();
  const router = useRouter();
  const pathname = usePathname();
  const completionRef = usePendingCompletion();
  const active = useRef(false);
  const [navigating, navigate] = useTransition();
  const [data, setData] = useState<Overview>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<Message | "" | { completed: Message }>("");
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
        setError("unavailable");
      } else if (cause instanceof ApiError && cause.status === 403) {
        setData(undefined);
        setError("denied");
      } else if (cause instanceof ApiError && cause.status === 409) {
        setError("conflict");
      } else if (cause instanceof ApiError && cause.status === 400) {
        setError("invalidInput");
      } else if (cause instanceof ZodError || (cause instanceof ApiError && cause.kind === "contract")) {
        setError("unexpected");
      } else {
        setError("unconfirmed");
      }
    } finally {
      setBusy(false);
    }
  }

  async function refresh(id?: string, completed?: Message) {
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

      setError({ completed });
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
          setError({ completed });
        } else if (cause instanceof ApiError && cause.status === 404) {
          setError("inaccessible");
        } else {
          setError("loadFailed");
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

  const notice = typeof error === "object"
    ? t("refreshFailed", { action: t(error.completed) })
    : error && t(error);
  return { data, current, busy: busy || navigating, error: notice, run, refresh };
}
