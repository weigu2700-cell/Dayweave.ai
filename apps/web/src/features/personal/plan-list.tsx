import { CalendarDays, CircleCheck, ListTodo, Clock3, ChevronRight } from "lucide-react";
import type { PersonalPlan, PlanSharing } from "@dayweave/contracts/personal-plans";
import { Tick } from "@dayweave/ui/web/tick";
import { PlanActions } from "./plan-actions";
import { useText } from "@/lib/i18n/language";
import { recipientLabels } from "./share-labels";
import { usePageActivity } from "@/lib/hooks/use-page-activity";
import { useState } from "react";
import type { usePlans } from "./use-plans";

export type ListProps = {
  daily: boolean;
  searching: boolean;
  later: () => void;
  today: string;
  groups: Map<string, PlanSharing["plans"]>;
  state: ReturnType<typeof usePlans>;
  open: (panel: (PersonalPlan & { moveTo?: string }) | { share: string }) => void;
};

function localMinute() {
  return new Date().toTimeString().slice(0, 5);
}

export function PlanList({ state, open, groups, today, daily, searching, later }: ListProps) {
  const { t } = useText();
  const { plans, busy, error } = state;
  const [clock, setClock] = useState(() => ({ today, minute: localMinute() }));
  const now = clock.today === today ? clock.minute : localMinute();
  const timed = groups.get("timed");
  const next = timed?.find((plan) => plan.time && plan.time >= now);
  const names = recipientLabels(state.people);
  const waiting = plans?.filter((plan) => !plan.completed && !plan.date).length;

  usePageActivity(() => setClock({ today, minute: localMinute() }), { visibleIntervalMs: 15000 });

  const locked = busy || !state.available;

  async function toggle(plan: PersonalPlan, completed: boolean) {
    const active = document.activeElement;
    const boxes = Array.from(document.querySelectorAll<HTMLElement>("[data-plan-list] [role=checkbox]"))
      .filter((box) => box.getClientRects().length);
    const index = boxes.findIndex((box) => box === active);
    const neighbor = boxes[index + 1] ?? boxes[index - 1];

    if (await state.quickChange(plan, { completed }) && index >= 0) {
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) {
          if (neighbor?.isConnected) {
            neighbor.focus();
          } else {
            document.querySelector<HTMLInputElement>(".plan-composer input")?.focus();
          }
        }
      });
    }
  }

  return (
    <>
      {!plans && !error && <p role="status">{t("loading")}</p>}
      {plans && daily && !searching && !timed && !groups.has("anytime") && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-line bg-white/80 px-4 py-3 text-sm text-muted">
          <CalendarDays size={18} />
          {t(!plans.length ? "noPlans" : groups.has("finished") ? "dayFinished" : "dayClear")}
          {!!waiting && <button className="min-h-8 px-2 text-pine" onClick={later}>{t("unscheduled")} · {waiting}</button>}
        </div>
      )}
      {plans && !groups.size && (!daily || searching) && <p className="py-5 text-sm text-muted">{t(searching ? "noPlanResults" : "emptyView")}</p>}
      {Array.from(groups, ([key, group]) => {
        const completed = group[0].completed;
        const label = key === "timed" || key === "anytime" || key === "overdue" || key === "unscheduled"
          ? t(key) : key === "finished" ? t("done") : key === today ? t("today") : key;
        const collapsible = daily && !searching && (key === "overdue" || completed);
        const Group = collapsible ? "details" : "section";
        const Heading = collapsible ? "summary" : "h3";

        return (
          <Group key={key} data-urgent={key === "overdue"} data-done={completed}
            className="group mb-3 data-[urgent=true]:border-orange-200 data-[urgent=true]:from-orange-50 data-[urgent=true]:to-orange-50/30 rounded-2xl border border-[#dce6fa] bg-linear-to-br from-[#edf4ff] to-[#f8fbff] px-4 pt-2 pb-1 shadow-[0_2px_6px_#17244b06] data-[done=true]:border-[#daebe6] data-[done=true]:from-[#e9f6f0] data-[done=true]:to-[#f8fcfa] sm:px-5">
            <Heading className="flex min-h-9 items-center gap-2 pb-1 text-sm font-semibold select-none [&:is(summary)]:cursor-pointer">
              {collapsible && <ChevronRight size={15} className="group-open:rotate-90" />}
              {completed ? <CircleCheck size={18} className="text-emerald-600" /> : key === "timed" ? <Clock3 size={18} className="text-desk-blue" /> : <ListTodo size={18} className="text-desk-blue" />}
              {label}
              <span className="rounded-md bg-white/85 px-1.5 text-xs font-normal text-muted tabular-nums">{group.length}</span>
            </Heading>
            <ul data-plan-list className="divide-y divide-slate-400/20">
              {group.map((plan) => (
                <li key={plan.planId} className="-mx-2 flex items-center gap-2.5 rounded-lg px-2 py-0.5 focus-within:bg-white/65 hover:bg-white/65">
                  <Tick title={plan.title} done={completed} busy={locked}
                    className="size-[18px] rounded-[5px] border border-slate-400 bg-white data-checked:border-transparent data-checked:bg-emerald-600 data-checked:text-white"
                    toggle={(value) => void toggle(plan, value)} />
                  <button disabled={locked} className="min-h-10 min-w-0 flex-1 justify-start gap-3 text-left text-sm"
                    aria-label={t("editPlanLabel", { title: plan.title })} onClick={() => open(plan)}>
                    {plan.time && <span className={`text-[13px] tabular-nums ${plan === next ? "font-semibold text-pine" : "text-muted"}`}>{plan.time}</span>}
                    <span className={`min-w-0 flex-1 wrap-anywhere ${completed ? "text-muted line-through" : ""}`}>
                      {plan.title}
                      {key === "timed" && plan.time && (plan === next || plan.time < now) && (
                        <small className={plan === next ? "ml-2 text-pine" : "ml-2 text-amber-800"}>{t(plan === next ? "nextPlan" : "pastTime")}</small>
                      )}
                      {state.available && plan.grants.some(({ scope }) => scope.mode === "details" && scope.completed) && (
                        <small className="block text-muted">{t("syncDone")} {plan.grants.filter(({ scope }) => scope.mode === "details" && scope.completed)
                          .map(({ recipientId }) => names.get(recipientId)).join(", ")}</small>
                      )}
                    </span>
                    {(key === "overdue" || (completed && !daily)) && <span className="text-xs text-muted">{plan.date ?? t("unscheduled")}</span>}
                  </button>
                  <PlanActions key={plan.version + ":" + locked} plan={plan} open={open} today={today} state={state} />
                </li>
              ))}
            </ul>
          </Group>
        );
      })}
    </>
  );
}
