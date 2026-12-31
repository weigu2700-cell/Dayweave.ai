import { useEffect, useEffectEvent, useReducer, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { PersonalPlan } from "@dayweave/contracts/personal-plans";
import { useText } from "@/lib/i18n/language";
import { ApiError } from "@/lib/http/client";
import { changePlan, getTrash } from "./api";
import type { usePlans } from "./use-plans";

export function PlanTrash({ state }: { state: ReturnType<typeof usePlans> }) {
  const { t, locale } = useText();
  const { token, save, busy } = state;
  const [rows, setRows] = useState<Awaited<ReturnType<typeof getTrash>> | "failed">();
  const [revision, reload] = useReducer((n: number) => n + 1, 0);
  const expire = useEffectEvent(state.onExpired);

  useEffect(() => {
    let active = true;

    let timer: number;

    getTrash(token).then((items) => {
      function prune() {
        if (!active) {
          return;
        }

        const now = performance.now();
        const visible = items.filter((item) => item.deadline > now);
        setRows(visible);
        // 服务端按删除时间倒序返回。30 天超过浏览器单次定时器上限。
        const next = visible.at(-1);

        if (next) {
          timer = window.setTimeout(prune, Math.min(86400000, Math.ceil(next.deadline - now)));
        }
      }

      prune();
    }, (cause: unknown) => {
      if (cause instanceof ApiError && cause.status === 401) {
        expire();
      } else if (active) {
        setRows("failed");
      }
    });

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [token, revision]);

  useEffect(() => {
    function sync() {
      if (!document.hidden) {
        setRows(undefined);
        reload();
      }
    }

    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);

    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  async function restore(plan: PersonalPlan) {
    await save(() => changePlan(token, plan.planId, { version: plan.version, trashed: false }));
    setRows(undefined);
    reload();
  }

  return (
    <>
      <p className="mt-2 mb-4 text-sm text-muted">{t("planRetention")}</p>
      {rows === "failed" ? (
        <p role="alert">{t("trashFailed")} <button onClick={reload}>{t("refresh")}</button></p>
      ) : !rows?.length ? (
        <p role="status" className="py-10 text-center">{t(rows ? "emptyTrash" : "loading")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.map((plan) => {
            const until = new Date(Date.parse(plan.trashedAt) + 30 * 86400000);
            const date = until.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });

            return (
              <li key={plan.planId} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <strong className="text-sm">{plan.title}</strong>
                  <p className="text-xs text-muted">{plan.date ?? t("unscheduled")} {plan.time} · {t(plan.completed ? "done" : "openPlans")}</p>
                  <p className="mt-1 text-xs text-muted">{t("restoreUntil", { date })}</p>
                </div>
                <button disabled={busy} onClick={() => void restore(plan)} className="flex items-center gap-1.5 px-3">
                  <RotateCcw size={15} aria-hidden />{t("restorePlan")}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
