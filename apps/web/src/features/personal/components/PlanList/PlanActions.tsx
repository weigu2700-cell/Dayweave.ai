import { Popover } from "@base-ui/react/popover";
import { ConfirmAction } from "@dayweave/ui/web/confirm-action";
import { shiftDay } from "@dayweave/contracts/days";
import type { PlanSharing } from "@dayweave/contracts/personal-plans";
import { CalendarDays, CalendarPlus, Clock3, Ellipsis, Share2 } from "lucide-react";
import { useState } from "react";
import { useText } from "@/lib/i18n/language";
import { changePlan } from "../../api/plans";
import type { ListProps } from "./types";

type Props = Pick<ListProps, "state" | "today" | "open"> & { plan: PlanSharing["plans"][number] };

export function PlanActions({ state, plan, today, open }: Props) {
  const { t } = useText();
  const [menu, show] = useState<"date" | "more">();
  const [custom, pick] = useState(plan.date ?? today);
  const { title, planId, version, grants } = plan;
  const locked = state.busy || !state.available;
  const shared = state.available && grants.length > 0;
  const tomorrow = shiftDay(today, 1);
  const share = (
    <button disabled={locked} className="flex min-h-9 items-center gap-1.5 bg-transparent px-2 text-xs font-medium text-pine"
      aria-label={t("sharePlanLabel", { title })} onClick={() => {
        show(undefined);
        open({ share: planId });
      }}>
      <Share2 size={15} aria-hidden />{shared ? t("shareCount", { total: grants.length }) : t("shareAction")}
    </button>
  );

  function move(date: string | null) {
    show(undefined);

    if (shared) {
      open({ ...plan, moveTo: date ?? "" });
    } else {
      void state.quickChange(plan, { date });
    }
  }

  return (
    <>
      {shared && share}
      {(["date", "more"] as const).map((key) => {
        const date = key === "date";
        const Icon = date ? CalendarDays : Ellipsis;
        const label = t(date ? "planMove" : "planMore", { title });

        return (
          <Popover.Root key={key} open={menu === key} onOpenChange={(value) => {
            show((current) => value ? key : current === key ? undefined : current);

            if (value) {
              pick(plan.date ?? today);
            }
          }}>
            <Popover.Trigger disabled={locked} className="desk-tool size-9 shrink-0" aria-label={label} title={label}>
              <Icon size={17} />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner align="end" sideOffset={5} className="z-20">
                <Popover.Popup aria-label={label} data-space-dialog className="plan-options max-h-[var(--available-height)] overflow-auto rounded-xl border border-line bg-white p-2 shadow-lg">
                  {date ? (
                    <>
                      <button disabled={plan.date === today} onClick={() => move(today)}><CalendarDays size={16} />{t("moveToday")}</button>
                      <button disabled={!tomorrow || plan.date === tomorrow} onClick={() => move(tomorrow)}><CalendarPlus size={16} />{t("moveTomorrow")}</button>
                      <button disabled={!plan.date} onClick={() => move(null)}><Clock3 size={16} />{t("unscheduled")}</button>
                      <form className="mt-2 flex gap-1 border-t border-line pt-2" onSubmit={(event) => {
                        event.preventDefault();
                        move(custom);
                      }}>
                        <input aria-label={t("customDay")} type="date" required className="mt-0 h-9 w-38 px-2 text-sm" value={custom} onChange={(e) => pick(e.target.value)} />
                        <button className="primary min-h-9 px-3" disabled={!custom || custom === plan.date}>{t(shared ? "reviewPlan" : "save")}</button>
                      </form>
                    </>
                  ) : (
                    <>
                      {!shared && state.people.length > 0 && share}
                      <ConfirmAction label={t("confirmDeleteTask")} title={t("deleteTaskTitle", { title })}
                        description={t(shared ? "sharedDelete" : "planRetention")} cancelLabel={t("cancel")} confirmLabel={t("deletePlan")}
                        onConfirm={() => {
                          show(undefined);
                          void state.save(() => changePlan(state.token, planId, { version, trashed: true }));
                        }} />
                    </>
                  )}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      })}
    </>
  );
}
