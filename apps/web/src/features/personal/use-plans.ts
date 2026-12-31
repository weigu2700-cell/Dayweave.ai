import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { PersonalPlan, PlanSharing } from "@dayweave/contracts/personal-plans";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { ApiError } from "@/lib/http/client";
import type { Message } from "@/lib/i18n/messages";
import { getPlans } from "./api";

export function usePlans() {
  const { token, onExpired } = useRequiredSession();
  const [snapshot, setSnapshot] = useState<PlanSharing>();
  const [available, setAvailable] = useState(false);
  const [error, setError] = useState<Message>();
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const pending = useRef<PersonalPlan | undefined>(undefined);

  function hideShares() {
    generation.current++;
    setAvailable(false);
    const saved = pending.current;

    setSnapshot((data) => {
      if (!data) {
        return;
      }

      const plans = data.plans.filter((item) => item.planId !== saved?.planId);

      if (saved && !saved.trashedAt) {
        plans.unshift({ ...saved, grants: [] });
      }

      return { plans, received: [], people: [] };
    });
  }

  async function refresh(signal?: AbortSignal) {
    if (document.hidden) {
      hideShares();
      return;
    }

    const id = ++generation.current;

    try {
      const items = await getPlans(token);

      if (!signal?.aborted && id === generation.current) {
        pending.current = undefined;
        setSnapshot(items);
        setAvailable(true);
        setError(undefined);
        return true;
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onExpired();
      } else if (!signal?.aborted && id === generation.current) {
        hideShares();
        setError(pending.current ? "savedOffline" : "plansUnavailable");
      }
    }
  }

  const sync = useEffectEvent(async (signal: AbortSignal) => {
    if (document.hidden) {
      hideShares();
    } else if (!busy || pending.current) {
      await refresh(signal);
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const update = () => void sync(controller.signal);

    update();
    window.addEventListener("focus", update, options);
    window.addEventListener("pageshow", update, options);
    document.addEventListener("visibilitychange", update, options);

    const timer = window.setInterval(() => {
      if (!document.hidden) {
        update();
      }
    }, 30000);

    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);

  async function save(send: () => Promise<PersonalPlan>, creating = false) {
    if (busy) {
      return false;
    }

    setError(undefined);
    setBusy(true);
    pending.current = undefined;
    generation.current++;

    try {
      pending.current = await send();
      // 分享范围与计划版本必须来自同一快照，不能用写入响应拼接旧授权。
      await refresh();
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onExpired();
      } else if (cause instanceof ApiError && [404, 409].includes(cause.status)) {
        if (await refresh()) {
          setError(creating ? "planConflict" : "planChanged");
        }
      } else {
        await refresh();
        setError("unconfirmed");
      }

      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    plans: snapshot?.plans, people: snapshot?.people ?? [], received: snapshot?.received ?? [],
    available, error, busy, token, save, refresh, onExpired, clearError: () => setError(undefined),
  };
}
