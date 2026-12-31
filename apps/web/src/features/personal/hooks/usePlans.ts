import { useEffect, useRef, useState } from "react";
import type { PersonalPlan, PlanSharing } from "@dayweave/contracts/personal-plans";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { ApiError } from "@/lib/http/client";
import type { Message } from "@/lib/i18n/messages";
import { usePageActivity } from "@/lib/hooks/use-page-activity";
import { changePlan, getPlans } from "../api/plans";

type Notice = { plan: PersonalPlan; before?: PersonalPlan; action: "movedPlan" | "addedPlan" | "finishedPlan" | "reopenedPlan" };

export function usePlans() {
  const { token, onExpired } = useRequiredSession();
  const [snapshot, setSnapshot] = useState<PlanSharing>();
  const [available, setAvailable] = useState(false);
  const [error, setError] = useState<Message>();
  const [busy, setBusy] = useState(false);
  const [notice, notify] = useState<Notice>();
  const feedback = useRef<Notice | undefined>(undefined);
  const pendingConflict = useRef<string | undefined>(undefined);
  const [conflict, setConflict] = useState<string>();
  const generation = useRef(0);
  const pending = useRef<PersonalPlan | undefined>(undefined);

  useEffect(() => {
    if (notice && !busy && available) {
      const timer = window.setTimeout(() => notify(undefined), 8000);
      return () => window.clearTimeout(timer);
    }
  }, [notice, busy, available]);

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

        // 写后的首次读取可能被聚焦刷新取代，只由最新快照消费一次提示。
        if (feedback.current) {
          notify(feedback.current);
          feedback.current = undefined;
        }

        if (pendingConflict.current) {
          setConflict(pendingConflict.current);
          pendingConflict.current = undefined;
        }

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

  usePageActivity((signal) => {
    if (document.hidden) {
      hideShares();
    } else if (!busy || pending.current) {
      void refresh(signal);
    }
  }, { initialAndPageShow: true, visibleIntervalMs: 30_000 });

  async function save(send: () => Promise<PersonalPlan>, creating = false, quick?: Pick<Notice, "action" | "before">, undoId?: string) {
    if (busy) {
      return false;
    }

    setError(undefined);
    setBusy(true);
    notify(undefined);
    clearError();
    feedback.current = undefined;
    pending.current = undefined;
    generation.current++;

    try {
      const plan = await send();
      pending.current = plan;

      // 分享范围与计划版本必须来自同一快照，不能用写入响应拼接旧授权。
      feedback.current = creating ? { plan, action: "addedPlan" } : quick && { plan, ...quick };
      await refresh();

      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onExpired();
      } else if (cause instanceof ApiError && [404, 409].includes(cause.status)) {
        pendingConflict.current = undoId;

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

  function quickChange(before: PersonalPlan, patch: { completed: boolean } | { date: string | null }) {
    const { planId, title, version, time } = before;
    const change = "completed" in patch ? { ...patch, version }
      : { title, date: patch.date, time: patch.date ? time : null, version };
    const action = "completed" in patch ? patch.completed ? "finishedPlan" : "reopenedPlan" : "movedPlan";
    return save(() => changePlan(token, planId, change), false, { before, action });
  }

  function undo() {
    if (!notice?.before || !available) {
      return;
    }

    // 必须使用原操作返回的版本，不能拿刷新后的版本覆盖别处做出的更改。
    const { planId, version } = notice.plan;
    const { title, date, time, completed } = notice.before;
    const patch = notice.action === "movedPlan" ? { title, date, time, version } : { completed, version };
    void save(() => changePlan(token, planId, patch), false, undefined, planId);
  }

  function clearError() {
    pendingConflict.current = undefined;
    setConflict(undefined);
    setError(undefined);
  }

  return {
    notice, undo, quickChange, conflict,
    plans: snapshot?.plans, people: snapshot?.people ?? [], received: snapshot?.received ?? [],
    available, error, busy, token, save, refresh, onExpired, clearError,
  };
}

export type PlanState = ReturnType<typeof usePlans>;
