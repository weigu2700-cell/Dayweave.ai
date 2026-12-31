import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { PersonalPlan } from "@dayweave/contracts/personal-plans";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { ApiError } from "@/lib/http/client";
import type { Message } from "@/lib/i18n/messages";
import { getPlans } from "./api";

export function usePlans() {
  const { token, onExpired } = useRequiredSession();
  const [plans, setPlans] = useState<PersonalPlan[]>();
  const [error, setError] = useState<Message>();
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  async function refresh(signal?: AbortSignal) {
    const id = ++generation.current;

    try {
      const items = await getPlans(token);

      if (!signal?.aborted && id === generation.current) {
        setPlans(items);
        setError(undefined);
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onExpired();
      } else if (!signal?.aborted && id === generation.current) {
        setError("plansUnavailable");
      }
    }
  }

  const sync = useEffectEvent(async (signal: AbortSignal) => {
    if (!busy && !document.hidden) {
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

    return () => controller.abort();
  }, []);

  async function save(send: () => Promise<PersonalPlan>) {
    setBusy(true);
    generation.current++;

    try {
      const saved = await send();
      generation.current++;
      setPlans((current = []) => current.some((plan) => plan.planId === saved.planId)
        ? current.map((plan) => plan.planId === saved.planId ? saved : plan)
        : [saved, ...current]);
      setError(undefined);
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onExpired();
      } else {
        setError(cause instanceof ApiError && cause.status === 409 ? "planConflict" : "unconfirmed");
      }

      return false;
    } finally {
      setBusy(false);
    }
  }

  return { plans, error, busy, token, save, refresh };
}
