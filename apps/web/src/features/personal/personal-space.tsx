"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { CalendarDays, LockKeyhole, Pencil, RefreshCw, Share2, Trash2, X } from "lucide-react";
import type { PersonalPlan, ShareChange } from "@dayweave/contracts/personal-plans";
import { ConfirmAction } from "@dayweave/ui/web/confirm-action";
import { routes } from "@/config/routes";
import { useText } from "@/lib/i18n/language";
import { changePlan, sharePlan } from "./api";
import { PlanForm } from "./plan-form";
import { PlanTrash } from "./plan-trash";
import { SharePanel } from "./share-panel";
import { SharedInbox } from "./shared-view";
import { usePlans } from "./use-plans";

export function PersonalSpace() {
  const { t } = useText();
  const state = usePlans();
  const { plans, token, save, refresh, busy, error, clearError } = state;
  const editTitle = useRef<HTMLInputElement>(null);
  const [panel, setPanel] = useState<PersonalPlan | "trash" | { share: string }>();
  const sharing = panel && panel !== "trash" && "share" in panel;
  const target = sharing && plans?.find((plan) => plan.planId === panel.share);
  const locked = busy || !state.available;

  function open(next: typeof panel) {
    clearError();
    setPanel(next);
  }

  function close() {
    setPanel(undefined);
  }

  async function submitShare(input: ShareChange) {
    if (await save(() => sharePlan(token, input))) {
      close();
    }
  }

  const warning = error && (
    <p role="alert" className="my-3">{t(error)}
      {panel && !state.available && <button onClick={() => void refresh()}>{t("refresh")}</button>}
    </p>
  );

  return (
    <section className="mx-auto mt-4 max-w-3xl">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>{t("personalSpace")}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <LockKeyhole size={14} aria-hidden />{t("onlyMe")}
          </p>
        </div>
        <Link href={routes.families} className="text-sm font-semibold text-pine hover:underline">
          {t("backFamilies")}
        </Link>
      </div>
      <SharedInbox state={state} />
      <PlanForm state={state} />
      <div className="mt-7 mb-3 flex flex-wrap items-center gap-1">
        <h2 className="mr-auto">{t("personalPlans")}</h2>
        <button className="flex items-center gap-2 bg-transparent px-2" disabled={busy || !plans} onClick={() => open("trash")}>
          <Trash2 size={15} aria-hidden />{t("trash")}
        </button>
        <button className="grid size-11 place-items-center bg-transparent p-0" aria-label={t("refresh")}
          title={t("refresh")} disabled={busy} onClick={() => void refresh()}>
          <RefreshCw size={16} aria-hidden />
        </button>
      </div>
      {!panel && warning}
      {!plans && !error && <p role="status">{t("loading")}</p>}
      {plans?.length === 0 && (
        <div className="panel grid justify-items-center gap-2 py-10 text-center">
          <CalendarDays className="mb-1 text-pine" aria-hidden />
          <strong>{t("noPlans")}</strong>
          <p className="text-sm text-muted">{t("noPlansHint")}</p>
        </div>
      )}
      {plans && [false, true].map((completed) => {
        const group = plans.filter((plan) => plan.completed === completed);

        if (!group.length) {
          return null;
        }

        return (
          <section key={String(completed)} className="panel mb-4">
            <h3 className="mb-2 text-sm font-semibold text-muted">{t(completed ? "done" : "openPlans")} · {group.length}</h3>
            <ul className="divide-y divide-line">
              {group.map((plan) => (
                <li key={plan.planId} className="flex flex-wrap items-center justify-end gap-1 py-2 sm:gap-3">
                  <label className="flex min-h-12 min-w-0 basis-full cursor-pointer items-center gap-3 sm:flex-1">
                    <input type="checkbox" aria-label={plan.title} checked={completed} disabled={locked}
                      className="m-0 size-5 shrink-0 accent-pine"
                      onChange={() => void save(() => changePlan(token, plan.planId, { version: plan.version, completed: !completed }))} />
                    <span className="grid min-w-0 gap-1">
                      <span className={`wrap-anywhere ${completed ? "text-muted line-through" : ""}`}>{plan.title}</span>
                      <span className="text-xs text-muted tabular-nums">{plan.date ?? t("unscheduled")} {plan.time}</span>
                    </span>
                  </label>
                  <button disabled={locked} className="flex min-h-11 items-center gap-2 bg-transparent px-2 text-pine enabled:hover:bg-mint"
                    aria-label={t("sharePlanLabel", { title: plan.title })} onClick={() => open({ share: plan.planId })}>
                    <Share2 size={16} aria-hidden />
                    {state.available && plan.grants.length ? t("shareCount", { total: plan.grants.length }) : t("shareAction")}
                  </button>
                  <button disabled={locked} className="grid size-11 place-items-center bg-transparent p-0"
                    aria-label={t("editPlanLabel", { title: plan.title })} title={t("editPlan")} onClick={() => open(plan)}>
                    <Pencil size={16} aria-hidden />
                  </button>
                  <fieldset key={plan.version} disabled={locked}>
                    <ConfirmAction label={t("confirmDeleteTask")} title={t("deleteTaskTitle", { title: plan.title })}
                      description={t(plan.grants.length ? "sharedDelete" : "planRetention")} cancelLabel={t("cancel")} confirmLabel={t("deletePlan")}
                      onConfirm={() => void save(() => changePlan(token, plan.planId, { version: plan.version, trashed: true }))} />
                  </fieldset>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <Dialog.Root open={!!panel} onOpenChange={(value) => !value && !busy && close()}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-20 bg-ink/25 backdrop-blur-[3px]" />
          <Dialog.Popup initialFocus={panel === "trash" || sharing ? undefined : editTitle}
            className="panel fixed top-1/2 left-1/2 z-30 max-h-[90dvh] w-[min(92vw,34rem)] -translate-1/2 overflow-auto overscroll-contain shadow-xl">
            <header className="flex items-center justify-between">
              <Dialog.Title>{t(panel === "trash" ? "trash" : sharing ? "shareAction" : "editPlan")}</Dialog.Title>
              <Dialog.Close disabled={busy} aria-label={t("close")} className="grid size-11 place-items-center bg-transparent p-0">
                <X size={18} aria-hidden />
              </Dialog.Close>
            </header>
            {warning}
            {panel === "trash" ? <PlanTrash state={state} /> : sharing ? (
              target && state.available ? (
                <SharePanel key={target.version} plan={target} people={state.people} busy={busy} submit={submitShare} />
              ) : !error && <p>{t("planChanged")}</p>
            ) : panel && <PlanForm state={state} editing={panel} titleRef={editTitle} close={close} />}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
