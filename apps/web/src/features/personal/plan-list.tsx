import { CalendarDays, CircleCheck, ListTodo, Pencil, Share2, Trash2 } from "lucide-react";
import type { PersonalPlan, PlanSharing } from "@dayweave/contracts/personal-plans";
import { Tick } from "@dayweave/ui/web/tick";
import { ConfirmAction } from "@dayweave/ui/web/confirm-action";
import { useText } from "@/lib/i18n/language";
import { changePlan } from "./api";
import type { usePlans } from "./use-plans";

type Props = {
  today: string;
  groups: Map<string, PlanSharing["plans"]>;
  state: ReturnType<typeof usePlans>;
  open: (panel: PersonalPlan | { share: string }) => void;
};

export function PlanList({ state, open, groups, today }: Props) {
  const { t } = useText();
  const { plans, token, save, busy, error } = state;
  const locked = busy || !state.available;

  return (
    <>
      {!plans && !error && <p role="status">{t("loading")}</p>}
      {plans && !groups.size && (
        <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white/80 px-4 py-12 text-center">
          <CalendarDays className="mb-2 size-12 rounded-2xl bg-mint p-3 text-desk-blue" aria-hidden />
          <strong>{t(plans.length ? "emptyView" : "noPlans")}</strong>
          <p className="text-sm text-muted">{t(plans.length ? "viewHint" : "noPlansHint")}</p>
        </div>
      )}
      {Array.from(groups, ([key, group]) => {
        const completed = group[0].completed;
        const label = key === "overdue" || key === "unscheduled" ? t(key) : key === today ? t("today") : key;

        return (
          <section key={key} data-urgent={key === "overdue"} data-done={completed}
            className="mb-3 data-[urgent=true]:border-orange-200 data-[urgent=true]:from-orange-50 data-[urgent=true]:to-orange-50/30 rounded-2xl border border-[#dce6fa] bg-linear-to-br from-[#edf4ff] to-[#f8fbff] px-4 pt-2 pb-1 shadow-[0_2px_6px_#17244b06] data-[done=true]:border-[#daebe6] data-[done=true]:from-[#e9f6f0] data-[done=true]:to-[#f8fcfa] sm:px-5">
            <h3 className="flex min-h-9 items-center gap-2 text-sm font-semibold">
              {completed ? <CircleCheck size={18} className="text-emerald-600" /> : <ListTodo size={18} className="text-desk-blue" />}
              {label}
              <span className="rounded-md bg-white/85 px-1.5 text-xs font-normal text-muted tabular-nums">{group.length}</span>
            </h3>
            <ul className="divide-y divide-slate-400/20">
              {group.map((plan) => (
                <li key={plan.planId} className="-mx-2 flex items-center gap-2 rounded-lg px-2 py-0.5 focus-within:bg-white/65 hover:bg-white/65">
                  <label className="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                    <Tick title={plan.title} done={completed} busy={locked}
                      className="size-[18px] rounded-[5px] border border-slate-400 bg-white data-checked:border-transparent data-checked:bg-emerald-600 data-checked:text-white"
                      toggle={(value) => void save(() => changePlan(token, plan.planId, { version: plan.version, completed: value }))} />
                    <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                      <span className={`wrap-anywhere ${completed ? "text-muted line-through" : ""}`}>{plan.title}</span>
                      <span className="shrink-0 text-xs font-normal text-muted tabular-nums">{completed || key === "overdue" ? plan.date ?? t("unscheduled") : ""} {plan.time}</span>
                    </span>
                  </label>
                  <button disabled={locked} className="flex min-h-9 shrink-0 items-center gap-1.5 bg-transparent px-2 text-xs font-medium text-muted enabled:hover:bg-mint data-[shared=true]:text-pine"
                    data-shared={state.available && !!plan.grants.length} title={t("shareAction")}
                    aria-label={t("sharePlanLabel", { title: plan.title })} onClick={() => open({ share: plan.planId })}>
                    <Share2 size={16} aria-hidden />
                    {state.available && plan.grants.length
                      ? t("shareCount", { total: plan.grants.length })
                      : t("shareAction")}
                  </button>
                  <button disabled={locked} className="desk-tool size-9"
                    aria-label={t("editPlanLabel", { title: plan.title })} title={t("editPlan")} onClick={() => open(plan)}>
                    <Pencil size={16} aria-hidden />
                  </button>
                  <fieldset key={plan.version} disabled={locked}>
                    <ConfirmAction icon={<Trash2 size={16} aria-hidden />} label={t("confirmDeleteTask")} title={t("deleteTaskTitle", { title: plan.title })}
                      description={t(plan.grants.length ? "sharedDelete" : "planRetention")} cancelLabel={t("cancel")} confirmLabel={t("deletePlan")}
                      onConfirm={() => void save(() => changePlan(token, plan.planId, { version: plan.version, trashed: true }))} />
                  </fieldset>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
