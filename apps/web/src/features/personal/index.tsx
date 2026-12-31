"use client";

import { Month } from "@/components/desk/Month";
import styles from "@/components/desk/desk.module.css";
import { useLocalDay } from "@/lib/hooks/useLocalDay";
import { PlanNavigation } from "./components/plan/PlanNavigation";
import { planViews, type Selection } from "./utils/planViews";
import { useRequiredSession } from "@/features/auth/session/SessionProvider";
import { useLayoutEffect, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { LockKeyhole, PanelLeft, RefreshCw, X } from "lucide-react";
import type { PersonalPlan, ShareChange } from "@dayweave/contracts/personal-plans";
import { PlanSummary } from "./components/plan/PlanSummary";
import { PlanList } from "./components/plan/PlanList";
import { Completion } from "@/components/Completion";
import { LanguagePicker, useText } from "@/lib/i18n";
import { sharePlan } from "./api/plans";
import { PlanForm } from "./components/plan/PlanForm";
import { PlanTrash } from "./components/plan/PlanTrash";
import { SharePanel } from "./components/sharing/SharePanel";
import { SharedInbox } from "./components/sharing/SharedInbox";
import { GoalBoard } from "./components/goal/GoalBoard";
import { useGoals } from "./hooks/useGoals";
import { usePlans } from "./hooks/usePlans";

export function PersonalSpace({ familyEntry }: { familyEntry: React.ReactNode }) {
  const { t, locale } = useText();
  const session = useRequiredSession();
  const [targets, setTargets] = useState(false);
  const goals = useGoals();
  const state = usePlans();
  const { plans, token, save, busy, error, clearError } = state;
  const refreshing = busy || goals.busy;
  const editTitle = useRef<HTMLInputElement>(null);
  const [panel, setPanel] = useState<(PersonalPlan & { moveTo?: string }) | "trash" | { share: string }>();
  const sharing = panel && panel !== "trash" && "share" in panel;
  const target = sharing && plans?.find((plan) => plan.planId === panel.share);
  const today = useLocalDay();
  const [query, setQuery] = useState<string>();
  const [hidden, setHidden] = useState(false);
  const [selection, select] = useState<Selection>({ filter: "today" });
  const daily = selection.filter === "today";
  const notice = !busy && state.available && state.notice;
  const { views, groups, upcoming } = planViews(plans ?? [], today, selection, query);
  const selected = selection.date ?? (selection.filter === "today" ? today : "");
  const dateLabel = new Date((selected || today) + "T12:00:00").toLocaleDateString(locale, { dateStyle: "full" });

  const rail = useRef<HTMLElement>(null);
  const [inlineInbox, setInlineInbox] = useState(false);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setInlineInbox(entry.contentRect.width === 0));
    observer.observe(rail.current!);
    return () => observer.disconnect();
  }, []);

  function openGoals() {
    setQuery(undefined);
    setTargets(true);
    void goals.refresh();
  }

  function selectDay(date: string) {
    setTargets(false);
    setQuery(undefined);
    select({ filter: "day", date });
  }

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

  const latest = state.conflict && plans?.find((plan) => plan.planId === state.conflict);
  const warning = (error || state.conflict) && (
    <p role="alert" className="my-3 wrap-anywhere">
      {state.conflict && state.available ? latest ? (
        <>{t("planChanged")} {latest.title} · {latest.date ?? t("unscheduled")} {latest.time} · {t(latest.completed ? "done" : "openPlans")}</>
      ) : t("undoMissing") : error && t(error)}
      {panel && !state.available && <button onClick={() => void state.refresh()}>{t("refresh")}</button>}
    </p>
  );

  return (
    <div data-space data-hidden={hidden} className={styles.desk}>
      <PlanNavigation familyEntry={familyEntry} views={views} selection={selection} searching={query !== undefined}
        targets={targets} openGoals={busy ? undefined : openGoals}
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
          <button className="desk-tool" aria-label={t("refresh")} title={t("refresh")} disabled={refreshing} onClick={() => {
            void state.refresh();
            void goals.refresh();
          }}>
            <RefreshCw size={16} className={refreshing ? "motion-safe:animate-spin" : ""} />
          </button>
          <LanguagePicker />
        </header>
        <div className={styles.page}>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="font-display text-[33px] leading-[41px] font-bold">
              {targets ? t("goals") : selection.filter === "day" ? selection.date : t(selection.filter)}
            </h2>
            {targets && goals.goals?.length ? <Completion done={goals.goals.filter((g) => g.completedMinutes >= g.estimatedMinutes).length} total={goals.goals.length} /> : null}
            {!targets && daily && (
              <>
                <span className="text-sm text-muted">{new Date(today + "T12:00:00").toLocaleDateString(locale, { month: "short", day: "numeric", weekday: "short" })}</span>
                {plans && <span className="ml-auto text-sm text-muted">{t("dayLeft", { total: views.today.length })}</span>}
              </>
            )}
            {!targets && selection.date && <button className="min-h-9 px-2 text-sm text-pine" disabled={busy} onClick={() => {
              setQuery(undefined);
              select({ filter: "today" });
            }}>{t("backToday")}</button>}
          </div>
          {query !== undefined && <input autoFocus type="search" className="mb-3" aria-label={t(targets ? "search" : "searchTasks")}
            placeholder={t(targets ? "search" : "searchTasks")} value={query} onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && setQuery(undefined)} />}
          <div hidden={!targets}>
            <p className="mb-3 flex items-center gap-1.5 text-[13px] text-muted"><LockKeyhole size={14} />{t("goalPrivate")}</p>
            <GoalBoard state={goals} today={today} query={query} />
          </div>
          <div hidden={targets}>
            <PlanForm state={state} selected={selected} daily={daily} />
            <p className="my-3 flex items-center gap-1.5 text-[13px] text-muted"><LockKeyhole size={14} />{t("onlyMe")}</p>
            {!panel && warning}
            <PlanList state={state} open={open} groups={groups} today={today} daily={daily} searching={!!query?.trim()}
              later={() => select({ filter: "unscheduled" })} />
          </div>
          {inlineInbox && <SharedInbox state={state} />}
        </div>
      </div>
      <aside ref={rail} className="min-w-0 overflow-auto border-l border-line bg-white px-5">
        <h2 className="flex h-[68px] items-center border-b border-line text-base">{dateLabel}</h2>
        <fieldset disabled={busy} className="min-w-0">
          <Month key={selected || today} items={plans ?? []} today={today} date={selected} label={t("planCalendar")}
            select={selectDay} />
        </fieldset>
        {!inlineInbox && <SharedInbox state={state} />}
        <fieldset disabled={busy} className="min-w-0">
          <PlanSummary upcoming={upcoming} today={today} goals={goals} select={selectDay} openGoals={openGoals} />
        </fieldset>
      </aside>
      {notice && !panel && !targets && (
        <div className="fixed bottom-6 left-1/2 z-10 flex max-w-[70vw] -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-800 px-4 py-2 text-sm text-white shadow-lg">
          <span role="status" className="truncate text-white">{t(notice.action)} · {notice.plan.title} · {notice.plan.date ?? t("unscheduled")}</span>
          {notice.before ? (
            <button className="min-h-8 shrink-0 px-2 text-blue-200" disabled={busy || !state.available} onClick={state.undo}>{t("undo")}</button>
          ) : (
            <button className="min-h-8 shrink-0 px-2 text-blue-200" onClick={() => {
              setQuery(undefined);
              select(notice.plan.date ? { filter: "day", date: notice.plan.date } : { filter: "unscheduled" });
            }}>{t("viewPlan")}</button>
          )}
        </div>
      )}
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
            ) : panel && <PlanForm state={state} editing={panel} moveTo={panel.moveTo} titleRef={editTitle} close={close} />}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
