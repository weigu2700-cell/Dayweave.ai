import { personalGoal, type NewGoal, type PersonalGoal } from "@dayweave/contracts/personal-goals";
import { useRef, useState } from "react";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { usePageActivity } from "@/lib/hooks/use-page-activity";
import { ApiError, request } from "@/lib/http/client";
import type { Message } from "@/lib/i18n/messages";

const path = "personal-goals";

export function useGoals() {
  const { token, onExpired } = useRequiredSession();
  const [goals, setGoals] = useState<PersonalGoal[]>();
  const [error, setError] = useState<Message>();
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const writing = useRef(false);

  async function refresh() {
    if (writing.current) {
      return;
    }

    const id = ++generation.current;

    try {
      const list = await request(path, { token, schema: personalGoal.array() });

      if (id === generation.current) {
        setGoals(list);
        setError(undefined);
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onExpired();
      } else if (id === generation.current) {
        setError("goalLoadError");
      }
    }
  }

  usePageActivity(() => {
    if (!document.hidden) {
      void refresh();
    }
  }, { initialAndPageShow: true });

  async function save(draft: NewGoal | { goalId: string; version: number; completedMinutes: number }) {
    if (writing.current) {
      return false;
    }

    writing.current = true;
    generation.current++;
    setBusy(true);
    setError(undefined);

    try {
      const result = "version" in draft
        ? await request(path + "/" + draft.goalId, {
          token, method: "PATCH", schema: personalGoal, body: { version: draft.version, completedMinutes: draft.completedMinutes },
        })
        : await request(path, { token, method: "POST", schema: personalGoal, body: draft });

      setGoals((current) => {
        const list = current ?? [];
        return list.some((item) => item.goalId === result.goalId)
          ? list.map((item) => item.goalId === result.goalId ? result : item)
          : [result, ...list];
      });

      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        onExpired();
      } else if (cause instanceof ApiError && cause.status === 409) {
        writing.current = false;
        await refresh();
      } else {
        setError("unconfirmed");
      }

      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return { goals, busy, error, refresh, save };
}

export type GoalState = ReturnType<typeof useGoals>;
