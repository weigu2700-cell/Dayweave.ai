"use client";

import { Month } from "@/components/desk/month";
import styles from "@/components/desk/desk.module.css";
import { useLocalDay } from "@/lib/use-local-day";
import { PlanNavigation } from "./plan-navigation";
import { planViews, type Selection } from "./plan-views";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { LockKeyhole, PanelLeft, RefreshCw, X } from "lucide-react";
import type { PersonalPlan, ShareChange } from "@dayweave/contracts/personal-plans";
import { PlanList } from "./plan-list";
import { Completion } from "@/components/completion";
import { LanguagePicker, useText } from "@/lib/i18n/language";
import { sharePlan } from "./api";
import { PlanForm } from "./plan-form";
import { PlanTrash } from "./plan-trash";
import { SharePanel } from "./share-panel";
import { SharedInbox } from "./shared-view";
import { GoalBoard } from "./goals/goal-board";
import { useGoals } from "./goals/use-goals";
import { usePlans } from "./use-plans";

export function PersonalSpace({ familyEntry }: { familyEntry: React.ReactNode }) {
  const { t, locale } = useText();
  const session = useRequiredSession();
  const [targets, setTargets] = useState(false);
  const goals = useGoals(targets);
  const state = usePlans();
  const { plans, token, save, busy, error, clearError } = state;
  const current = targets ? goals : state;
  const editTitle = useRef<HTMLInputElement>(null);
  const [panel, setPanel] = useState<PersonalPlan | "trash" | { share: string }>();
  const sharing = panel && panel !== "trash" && "share" in panel;
  const target = sharing && plans?.find((plan) => plan.planId === panel.share);
  const today = useLocalDay();
  const [query, setQuery] = useState<string>();
  const [hidden, setHidden] = useState(false);
  const [selection, select] = useState<Selection>({ filter: "allOpen" });
  const { views, groups } = planViews(plans ?? [], today, selection, query);
  const selected = selection.date ?? (selection.filter === "today" ? today : "");
  const dateLabel = new Date((selected || today) + "T12:00:00").toLocaleDateString(locale, { dateStyle: "full" });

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
      {panel && !state.available && <button onClick={() => void state.refresh()}>{t("refresh")}</button>}
    </p>
  );

  return (
    <div data-space data-hidden={hidden} className={styles.desk}>
      <PlanNavigation familyEntry={familyEntry} views={views} selection={selection} searching={query !== undefined}
        targets={targets} openGoals={busy ? undefined : () => {
          setQuery(undefined);
          setTargets(true);
          void goals.refresh();
        }}
        search={() => setQuery(query === undefined ? "" : undefined)} choose={(filter) => {
          setQuery(undefined);
          setTargets(false);
          select({ filter });
        }}
        logout={session.logout} exiting={session.busy} locked={busy || !plans} trash={() => open("trash")} />
      <div className={styles.center}>
        <header className="flex h-[68px] shrink-0 items-center gap-3.5 border-b border-line px-(--pad)">
          <button className="desk-tool" aria-label={t("toggleSide")} title={t("toggleSide")} onClick={() => setHidden(!hidden)}>
            <PanelLeft size={17} />
          </button>
          <span className="size-[26px] rounded-lg bg-[url(/desk/cover.webp)] bg-size-[335%_auto] bg-position-[85%_61%]" />
          <h1 className="mr-auto text-base tracking-normal">{t("personalSpace")}</h1>
          <button className="desk-tool" aria-label={t("refresh")} title={t("refresh")} disabled={current.busy} onClick={() => void current.refresh()}>
            <RefreshCw size={16} className={current.busy ? "motion-safe:animate-spin" : ""} />
          </button>
          <LanguagePicker />
        </header>
        <div className={styles.page}>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="font-display text-[33px] leading-[41px] font-bold">
              {targets ? t("goals") : selection.filter === "day" ? selection.date : t(selection.filter)}
            </h2>
            {targets && goals.goals?.length ? <Completion done={goals.goals.filter((g) => g.completedMinutes >= g.estimatedMinutes).length} total={goals.goals.length} /> : null}
            {!targets && !!plans?.length && <Completion done={views.done.length} total={plans.length} />}
          </div>
          {query !== undefined && <input autoFocus type="search" className="mb-3" aria-label={t(targets ? "search" : "searchTasks")}
            placeholder={t(targets ? "search" : "searchTasks")} value={query} onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && setQuery(undefined)} />}
          <div hidden={!targets}>
            <p className="mb-3 flex items-center gap-1.5 text-[13px] text-muted"><LockKeyhole size={14} />{t("goalPrivate")}</p>
            <GoalBoard state={goals} today={today} query={query} />
          </div>
          <div hidden={targets}>
            <PlanForm state={state} selection={selection} selected={selected} showOpen={() => select({ filter: "allOpen" })} />
            <p className="my-3 flex items-center gap-1.5 text-[13px] text-muted"><LockKeyhole size={14} />{t("onlyMe")}</p>
            {!panel && warning}
            <PlanList state={state} open={open} groups={groups} today={today} />
          </div>
        </div>
      </div>
      <aside className="min-w-0 overflow-auto border-l border-line bg-white px-5">
        <h2 className="flex h-[68px] items-center border-b border-line text-base">{dateLabel}</h2>
        <fieldset disabled={busy} className="min-w-0">
          <Month key={selected || today} items={plans ?? []} today={today} date={selected} label={t("planCalendar")}
            select={(date) => {
              setTargets(false);
              setQuery(undefined);
              select({ filter: "day", date });
            }} />
        </fieldset>
        <SharedInbox state={state} />
      </aside>
      <Dialog.Root open={!!panel} onOpenChange={(value) => !value && !busy && close()}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-20 bg-ink/25 backdrop-blur-[3px]" />
          <Dialog.Popup data-space-dialog initialFocus={panel === "trash" || sharing ? undefined : editTitle}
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
    </div>
  );
}
