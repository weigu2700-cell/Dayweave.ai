import { useCalendarView } from "./useCalendarView";
import { Completion } from "@/components/Completion";
import { useText } from "@/lib/i18n";
import { categoryLabels } from "./shared/labels";
import { Dialog } from "@base-ui/react/dialog";
import { taskOverlapIndex } from "@dayweave/contracts/task-overlap";
import { isOverdue } from "@dayweave/core/days";
import type { CreateTask } from "@dayweave/contracts";
import { LayoutGrid, List } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { SyncNote } from "../../../api/note";
import { FamilyCalendar } from "./Calendar";
import { DeskHeader } from "./DeskHeader";
import { Composer, type Seed } from "./Composer";
import { Brief, DayRail } from "./DayRail";
import { InboxPanel } from "./Inbox/InboxPanel";
import { Inbox, InboxBell } from "./Inbox";
import type { useDeskSync } from "../../../hooks/useDeskSync";
import { Navigation } from "./Navigation";
import { TaskEditor, type EditTask } from "./TaskEditor";
import { SpaceMenu } from "./SpaceMenu";
import type { usePolls } from "../../../hooks/usePolls";
import { PollBoard } from "./PollBoard";
import { HandoffList } from "./HandoffList";
import { TaskTiles } from "./TaskTiles";
import { TrashPopup } from "./TrashPopup";
import type { Category, Item, Person, TaskTrash } from "./types";
import { deskView, viewName } from "./view";
import styles from "@/components/desk/desk.module.css";
import motion from "./shared/motion.module.css";

type Props = Omit<ComponentProps<typeof Composer>, "seed" | "assignees" | "overlaps"> & {
  inbox?: ReturnType<typeof useDeskSync>["inbox"];
  note?: SyncNote;
  votes?: ReturnType<typeof usePolls>;
  stale?: boolean;
  title: string;
  items: Item[];
  people: Person[];
  today: string;
  edit?: EditTask;
  handoff?: ComponentProps<typeof TaskEditor>["handoff"];
  retime?: ComponentProps<typeof TaskEditor>["retime"];
  trash?: TaskTrash;
  suggest?: ComponentProps<typeof TaskEditor>["suggest"];
  undo?: ReactNode;
  change: (item: Item, completed: boolean) => void;
  step: (item: Item, stepId: string, done: boolean) => void;
  demo?: boolean;
  controls?: ReactNode;
  logout?: () => void;
};

export function Desk({ inbox, votes, note, trash, stale, title, items, today, people, busy, generate, save, change, step, edit, retime, handoff, suggest, undo, demo = false, controls, logout }: Props) {
  const { t, locale } = useText();
  const names = categoryLabels(t);
  const [view, setView] = useState({ selected: "today", query: "" });
  const { selected, query } = view;
  const [list, setList] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [seed, setSeed] = useState<Seed>();
  const [detail, setDetail] = useState<Item>();
  const [panel, setPanel] = useState("");
  const overlaps = useMemo(() => taskOverlapIndex(items), [items]);
  const { counts, visible, done, category } = deskView(items, today, selected, query, demo ? undefined : people[0]?.id);
  counts.review += votes?.polls?.filter((poll) => !poll.closed && !poll.choice).length ?? 0;
  const calendarView = useCalendarView(today);
  const [showInbox, setShowInbox] = useState(false);
  const messages = showInbox && inbox;
  const messageId = useRef<string>(undefined);

  function closeInbox() {
    setShowInbox(false);

    if (messages) {
      messages.collapse();
    }
  }

  function returnToInbox() {
    return document.querySelector<HTMLElement>(`[data-notification="${messageId.current}"] [data-inspect]:enabled`)
      ?? document.querySelector<HTMLElement>("[data-notification-filter][aria-pressed=true]");
  }

  const calendar = selected === "calendar";
  const reviewing = !demo && selected === "review";
  const date = /^\d{4}-/.test(selected) ? selected : today;
  const day = new Date(date + "T12:00:00");
  const person = people.find((p) => p.id === selected);
  const heading = category ? names[category] : person?.name ?? t(viewName(selected) ?? "schedule");

  if (panel === "details" && detail && !items.some((task) => task.taskId === detail.taskId)) {
    setPanel("");
    setDetail(undefined);
  }

  function choose(key: string, focusDate?: string) {
    if (focusDate) {
      calendarView.focusDate(focusDate);
    }

    if (window.matchMedia("(width < 1040px)").matches) {
      setHidden(false);
    }

    closeInbox();
    setView({ selected: key === today ? "today" : key, query: "" });
    setPanel("");
  }

  function add(group: Category = category ?? "其他", text = "") {
    if (reviewing) {
      choose("today");
    }

    setSeed({ text, category: group, date: selected === "unscheduled" ? null : date });
  }

  function schedule(date: string, time?: string, endTime?: string) {
    calendarView.setAnchor(date);
    choose(date);
    setSeed({ text: "", date, category: "其他", calendar: { time, endTime } });
  }

  function inspect(item: Item) {
    // 保存结束前重开详情会读到旧安排。
    if (busy) {
      return;
    }

    setDetail(item);
    setPanel("details");
  }

  function action(key: string) {
    switch (key) {
      case "signOut": return logout?.();
      case "personal": return choose(people[0].id);
      case "search": return choose("search");
      case "resetDemo": return location.reload();
      default:
        setDetail(undefined);
        setPanel(key);
    }
  }

  async function confirm(draft: CreateTask, submissionId: string) {
    const saved = await save(draft, submissionId);

    if (typeof saved !== "string") {
      const target = saved.date === today ? "today" : saved.date ?? "unscheduled";
      // 保存期间若已切换视图，保留用户的新选择。
      setView((current) => current === view ? { selected: target, query: "" } : current);
    }

    return saved;
  }

  const overdue = selected === "overdue";
  const headingRef = useRef<HTMLHeadingElement>(null);
  const completing = useRef<string | null>(null);

  // 勾选后原行会被移除。如果用户已移到其他控件，不抢回焦点。
  useEffect(() => {
    if (busy || !completing.current) {
      return;
    }

    const removed = !visible.some((item) => item.taskId === completing.current);
    completing.current = null;

    if (overdue && removed && document.activeElement === document.body) {
      headingRef.current?.focus();
    }
  }, [busy, overdue, visible]);

  const bell = inbox && (
    <InboxBell count={stale ? undefined : inbox.count} active={!!messages} open={() => {
      if (messages) {
        closeInbox();
      } else {
        setShowInbox(true);
        void inbox.retry();
      }
    }} />
  );

  const leftView = detail && (reviewing || (overdue && isOverdue(detail, today)))
    && !visible.some((task) => task.taskId === detail.taskId);

  return (
    <div className={`${styles.desk} ${motion.surface}`} data-desk data-hidden={hidden}>
      <Navigation notifications={bell} busy={busy} people={people} demo={demo} selected={selected} choose={choose} counts={counts} action={action}>
        {calendar ? (
          <div className="min-h-0 flex-1 overflow-auto px-1">
            <Brief items={items} today={today} overlaps={overlaps} busy={busy} inspect={inspect} />
            <h3 className="my-4 text-sm font-semibold">{t("pending")}</h3>
            {items.filter((item) => !item.completed && item.date === today)
              .sort((a, b) => (a.time ?? "24").localeCompare(b.time ?? "24"))
              .map((item) => (
                <button key={item.taskId} className="w-full justify-start gap-2 border-b border-slate-100 py-2 text-sm"
                  disabled={busy} onClick={() => inspect(item)}>
                  <span className="text-xs text-slate-500 tabular-nums">{item.time ?? t("allDay")}</span>
                  <span className="min-w-0 truncate">{item.title}</span>
                </button>
              ))}
            <button className="mt-5 w-full bg-indigo-50 py-2 text-sm text-indigo-700" onClick={() => choose("review")}>
              {t("review")} · {counts.review}
            </button>
          </div>
        ) : undefined}
      </Navigation>
      {messages && (
        <InboxPanel suspended={!!panel} close={closeInbox}>
          <Inbox {...messages} family={title} close={() => {
            closeInbox();
            document.querySelector<HTMLButtonElement>("[data-inbox-bell]")?.focus();
          }} today={today} busy={busy || messages.busy} error={!!stale || messages.error}
            retry={messages.refreshDesk}
            inspect={(message) => {
              const item = items.find((task) => task.taskId === message.taskId);

              // 撤回再发给同一人也必须按请求版本区分，不能用最新任务替换旧请求。
              if (!item || item.version !== message.requestVersion || item.handoffTo !== people[0].id) {
                messages.refreshDesk();
                return;
              }

              messageId.current = message.id;
              inspect(item);
              void messages.read(message);
            }} />
        </InboxPanel>
      )}
      {calendar && (
        <div className="col-start-3 -col-end-1 row-start-1 flex min-h-0 min-w-0 flex-col bg-white">
          <DeskHeader title={title} people={people} demo={demo} toggle={() => setHidden(!hidden)} action={action} />
          {stale && <p role="status" className="text-sm text-amber-800">{t("deskStale")}</p>}
          <FamilyCalendar demo={demo} disabled={busy || !!stale} add={schedule} date={calendarView.anchor} select={calendarView.setAnchor}
            members={calendarView.members} setMembers={calendarView.setMembers} hidden={calendarView.excluded} hide={calendarView.exclude}
            items={items} people={people} today={today} inspect={inspect} />
        </div>
      )}
      <div className={styles.center} hidden={calendar}>
        <DeskHeader title={title} people={people} demo={demo} toggle={() => setHidden(!hidden)} action={action} />
        <div className={styles.page}>
          <div className="mb-[17px] flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 ref={headingRef} tabIndex={-1} className="truncate text-2xl font-semibold">{heading}</h2>
            {reviewing ? null : overdue ? (
              <span role="status" className="text-sm text-slate-500 tabular-nums">
                {visible.length > 0 && t("overdueCount", { count: visible.length })}
              </span>
            ) : (
              <>
                <span className="shrink-0 text-sm text-slate-500">{day.toLocaleDateString(locale, { month: "short", day: "numeric", weekday: "short" })}</span>
                <Completion done={done} total={visible.length} />
              </>
            )}
          </div>
          {selected === "search" && <input autoFocus aria-label={t("searchTasks")} className="mb-3" value={query} onChange={(e) => setView({ selected, query: e.target.value })} />}
          {stale && <p role="status" className="mb-2 text-sm text-amber-800">{t("deskStale")}</p>}
          <div hidden={reviewing}>
            <Composer overlaps={overlaps} assignees={edit && people} seed={seed} busy={busy} generate={generate} save={confirm} />
          </div>
          <div className={styles.tools} hidden={reviewing}>
            <SpaceMenu category={category} choose={choose} />
            {!demo && <span className="text-xs text-slate-500">{t("familyShared")}</span>}
            <div className={styles.switcher}>
              <button title={t("board")} aria-label={t("board")} aria-pressed={!list} onClick={() => setList(false)}><LayoutGrid size={16} /></button>
              <button title={t("list")} aria-label={t("list")} aria-pressed={list} onClick={() => setList(true)}><List size={16} /></button>
            </div>
          </div>
          {reviewing ? (
            <>
              {votes?.error && (
                <div role="alert" className="mb-3 flex items-center gap-3 text-sm text-amber-900">
                  {t(votes.error)}
                  <button disabled={votes.busy} className="text-blue-700" onClick={() => void votes.refresh()}>{t("refresh")}</button>
                </div>
              )}
              {votes?.polls ? (
                <PollBoard polls={votes.polls} busy={busy || votes.busy} create={votes.create} change={votes.change}
                  people={people} schedule={votes.schedule} />
              ) : !votes?.error && <p role="status">{t("loading")}</p>}
              {(visible.length > 0 || votes?.polls?.length === 0) && (
                <HandoffList items={visible} viewer={people[0].id} busy={busy} inspect={inspect} />
              )}
            </>
          ) : <TaskTiles overlaps={overlaps} overdueOn={overdue ? today : undefined} key={selected} items={visible} busy={busy}
            category={category} list={list} add={add} inspect={inspect} step={step}
            change={(item, done) => {
              completing.current = overdue && done ? item.taskId : null;
              change(item, done);
            }} />}
        </div>
      </div>
      <DayRail openCalendar={(day) => choose("calendar", day)} overlaps={overlaps} hidden={calendar} busy={busy} note={note} people={people} items={items} today={today} date={date} demo={demo} select={choose}
        assist={(text) => add("其他", text)} inspect={inspect} />
      {undo && <div className="fixed bottom-5 left-1/2 z-10 -translate-x-1/2">{undo}</div>}
      <Dialog.Root open={!!panel} onOpenChange={(open) => !open && setPanel("")}>
        <Dialog.Portal>
          <Dialog.Backdrop className={`${motion.backdrop} fixed inset-0 z-20 bg-slate-900/20 backdrop-blur-[2px]`} />
          {panel === "trash" && trash ? (
            <TrashPopup trash={trash} busy={busy} people={people} />
          ) : detail && edit ? (
            <TaskEditor overlaps={overlaps} today={today} move={trash?.move}
              items={items} retime={retime} scope={panel} onScope={setPanel}
              handoff={handoff} blocked={!!messages && (stale || messages.error)}
              finalFocus={messages ? returnToInbox : leftView ? headingRef : undefined}
              changed={items.some((task) => task.taskId === detail.taskId && task.version !== detail.version)}
              open={!!panel} key={detail.taskId} item={detail} busy={busy} people={people} save={edit}
              suggest={suggest} close={() => setPanel("")} locate={() => choose(detail.date ?? "unscheduled")} />
          ) : (
            <Dialog.Popup inert={!panel}
              className={`${motion.popup} panel fixed top-1/2 left-1/2 z-30 grid max-h-[85vh] w-[min(92vw,476px)] -translate-1/2 gap-4 overflow-auto`}>
              <Dialog.Title>{detail ? t("details") : t("manageFamily")}</Dialog.Title>
              {detail ? (
                <>
                  <button className="justify-self-start" onClick={() => choose(detail.date ?? "unscheduled")}>
                    {detail.date ?? t("unscheduled")}
                  </button>
                  <span>{detail.title}</span>
                </>
              ) : controls ?? people.map((p) => (
                <button key={p.id} onClick={() => choose(p.id)}>{p.name}</button>
              ))}
              <Dialog.Close>{t("close")}</Dialog.Close>
            </Dialog.Popup>
          )}
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
