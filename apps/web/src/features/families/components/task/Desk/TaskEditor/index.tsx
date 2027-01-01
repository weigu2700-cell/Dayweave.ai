import { stepLabels, taskLabels } from "../shared/labels";
import type { Message } from "@/lib/i18n/messages";
import type { TaskOverlapIndex } from "@dayweave/contracts/task-overlap";
import { useText } from "@/lib/i18n";
import { editableTask, maxTaskSteps, taskEditSchema, type TaskEdit, type TaskHandoff } from "@dayweave/contracts";
import { isOverdue, shiftDay } from "@dayweave/contracts/days";
import { StepEditor } from "@dayweave/ui/web/step-editor";
import { TaskFields } from "@dayweave/ui/web/task-fields";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { Button } from "@base-ui/react/button";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowRight, CalendarDays, NotebookPen, Pencil, X } from "lucide-react";
import { type RefObject, useRef, useState } from "react";
import { WeeklyTime, type Retime } from "./WeeklyTime";
import { OverlapNotice } from "../shared/OverlapNotice";
import { HandoffPanel } from "./HandoffPanel";
import { stepChanges } from "./stepChanges";
import { AdjustmentBar } from "./AdjustmentBar";
import { ConfirmAction } from "@dayweave/ui/web/confirm-action";
import type { Item, Person, SuggestEdit, TaskTrash } from "../types";
import styles from "./index.module.css";
import motion from "../shared/motion.module.css";

const action = "flex min-h-9 items-center gap-1.5 rounded-lg text-[13px] font-medium";
const secondary = `${action} bg-transparent enabled:hover:bg-slate-100`;

export type EditTask = (item: Item, draft: TaskEdit) => Promise<Message | "">;

function changes(item: Item, next: TaskEdit, people: Person[], t: ReturnType<typeof useText>["t"]) {
  const before = editableTask(item);
  const labels = taskLabels(t);

  function name(id: TaskEdit["assigneeId"]) {
    const person = people.find((member) => member.id === id);

    if (!person) {
      return id ? labels.stale : labels.unassigned;
    }

    return [labels.unassigned, labels.stale].includes(person.name) ? labels.memberName(person.name) : person.name;
  }

  const rows = [
    [t("title"), before.title, next.title],
    [labels.category, labels.categories[before.category], labels.categories[next.category]],
    [labels.date, before.date, next.date],
    [labels.time, before.time, next.time],
    [labels.endTime, before.endTime ?? null, next.endTime ?? null],
  ].filter(([, from, to]) => from !== to);

  if (before.assigneeId !== next.assigneeId) {
    rows.push([labels.assignee, name(before.assigneeId), name(next.assigneeId)]);
  }

  return [...rows, ...stepChanges(item.steps ?? [], next.steps, t)];
}

function QuickDates({ today, date, choose }: {
  today: string;
  date: string | null;
  choose: (date: string) => void;
}) {
  const { t } = useText();
  const options = [[today, t("moveToday")], [shiftDay(today, 1), t("moveTomorrow")]] as const;

  return (
    <div className="-mt-1.5 flex gap-2">
      {options.map(([day, label]) => day && (
        <Button key={day} title={day} aria-pressed={date === day} onClick={() => choose(day)}
          className="min-h-8 rounded-lg bg-slate-50 px-2.5 text-[13px] font-medium text-slate-600 enabled:hover:bg-blue-50 aria-pressed:bg-blue-100 aria-pressed:text-blue-700">
          {label}
        </Button>
      ))}
    </div>
  );
}

export function TaskEditor({ items, overlaps, retime, handoff, scope, onScope, move, changed, open, item, today, finalFocus, people, busy, save, suggest, close, locate }: {
  today: string;
  overlaps: TaskOverlapIndex;
  items: Item[];
  retime?: Retime;
  handoff?: (item: Item, change: TaskHandoff) => Promise<Message | "">;
  scope: string;
  onScope: (scope: string) => void;
  finalFocus?: RefObject<HTMLElement | null>;
  changed: boolean;
  move?: TaskTrash["move"];
  open: boolean;
  item: Item;
  people: Person[];
  busy: boolean;
  save: EditTask;
  suggest: SuggestEdit | undefined;
  close: () => void;
  locate: () => void;
}) {
  const { t } = useText();
  const [draft, setDraft] = useState(() => editableTask(item));
  const [error, setError] = useState<Message | "" | number>("");
  const warning = changed ? "taskChanged" : error;
  const [animateSteps] = useAutoAnimate<HTMLDivElement>({ duration: 170, animations: { remove: false } });
  const form = useRef<HTMLFieldSetElement>(null);
  const parsed = taskEditSchema.safeParse(draft);
  const preview = changes(item, parsed.data ?? draft, people, t);

  const current = !changed && items.find((task) => task.taskId === item.taskId && !task.completed);
  const batch = scope === "following" || scope === "series";
  const timeChanged = draft.time !== (item.time ?? null);
  const timeOnly = parsed.success && preview.length === (timeChanged ? 1 : 0);

  async function submit() {
    if (!parsed.success) {
      const [field, index] = parsed.error.issues[0].path;

      if (field === "steps" && typeof index === "number") {
        form.current?.querySelector<HTMLInputElement>(`[data-step="${index}"]`)?.focus();
        setError(index + 1);
      } else {
        setError(draft.endTime && (!draft.time || draft.endTime <= draft.time) ? "invalidEnd" : "invalidEdit");
      }

      return;
    }

    const failure = await save(item, parsed.data);

    if (!form.current) {
      return;
    }

    if (failure) {
      setError(failure);
    } else {
      close();
    }
  }

  return (
    <Dialog.Popup finalFocus={finalFocus} inert={!open} className={`${styles.popup} ${motion.popup}`}>
      <header className="flex items-center justify-between px-6 pt-4">
        <Dialog.Title className="flex items-center gap-2 text-sm font-medium text-slate-600">
          <NotebookPen size={16} aria-hidden />{t("details")}
          {item.weekly && (
            <span className="rounded-md bg-blue-50 px-2 py-1 text-xs text-blue-700">
              {t("occurrence", item.weekly)}
            </span>
          )}
        </Dialog.Title>
        {item.weekly && retime && (
          <select aria-label={t("timeScope")} disabled={busy} value={scope}
            className="ml-auto mr-3 h-8 w-auto cursor-pointer rounded-lg border border-slate-200 bg-white px-2 text-[13px] font-medium text-blue-700 hover:bg-blue-50"
            onChange={(event) => onScope(event.target.value)}>
            <option value="details">{t("onlyThis")}</option>
            <option value="following" disabled={!timeOnly}>{t("followingTime")}</option>
            <option value="series" disabled={!timeOnly}>{t("seriesTime")}</option>
          </select>
        )}
        <Dialog.Close aria-label={t("close")}
          className="-mr-2 grid size-8 min-h-0 place-items-center rounded-lg bg-transparent p-0 text-slate-500 enabled:hover:bg-slate-100"><X size={18} /></Dialog.Close>
      </header>
      {batch && retime && item.weekly && (
        <WeeklyTime item={item} weekly={item.weekly} items={items} following={scope === "following"}
          initialTime={draft.time} busy={busy} save={retime} close={close} />
      )}
      <div hidden={batch} className="min-h-0 overflow-y-auto overscroll-contain">
        <fieldset ref={form} disabled={busy} className="grid min-w-0 gap-4 px-6 pt-2 pb-5">
          <label className={`${styles.title} flex cursor-text items-center gap-2 text-slate-400`}>
            <textarea rows={1} aria-label={t("taskTitle")} title={draft.title} placeholder={t("taskTitle")} value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            <Pencil size={15} aria-hidden />
          </label>
          <TaskFields labels={taskLabels(t)}
            value={draft}
            assignees={people}
            onChange={(fields) => {
              const next = { ...draft, ...fields };

              if (error === "invalidEnd" && (!next.endTime || (next.time && next.endTime > next.time))) {
                setError("");
              }

              setDraft({
                ...next,
                time: next.time ?? null,
                assigneeId: next.assigneeId ?? null,
              });
            }}
          />
          {current && (
            <OverlapNotice tasks={overlaps.others({ ...current, date: draft.date, time: draft.time, endTime: draft.endTime }, draft.assigneeId)}
              name={people.find((person) => person.id === draft.assigneeId)?.name} />
          )}
          {handoff && current && (
            <HandoffPanel item={current} overlaps={overlaps} people={people} dirty={!parsed.success || !!preview.length}
              send={async (change) => {
                const failure = await handoff(item, change);

                if (failure) {
                  setError(failure);
                } else if (form.current) {
                  close();
                }
              }} />
          )}
          {isOverdue(item, today) && (
            <QuickDates today={today} date={draft.date} choose={(date) => setDraft((current) => ({ ...current, date }))} />
          )}
          {suggest && <AdjustmentBar draft={draft} change={setDraft} suggest={suggest} />}
          <StepEditor sortable listRef={animateSteps} labels={stepLabels(t, maxTaskSteps)} limit={maxTaskSteps} busy={busy}
            invalidItem={typeof error === "number" ? error : undefined} steps={draft.steps} change={(steps) => {
              setError("");
              setDraft({ ...draft, steps });
            }} />
          {!!preview.length && (
            <section aria-label={t("changes")} className={`${motion.preview} grid gap-2 border-t border-slate-100 pt-4 text-[13px] tabular-nums`}>
              <h3 className="mb-1 flex items-center gap-2 font-semibold">
                {t("changes")} <span className="rounded-md bg-blue-50 px-1.5 text-xs leading-5 text-blue-600">{preview.length}</span>
              </h3>
              {preview.map(([label, from, to, stepId]) => (
                <div key={stepId ?? label} className="grid grid-cols-[4.5rem_1fr_2rem_1fr] items-center gap-2 whitespace-pre-wrap text-slate-500 wrap-anywhere">
                  <span>{label}</span>
                  <span>{from ?? t("unknown")}</span>
                  <ArrowRight className="justify-self-center text-slate-400" size={14} aria-hidden />
                  <strong className="font-medium text-[#3065dd]">{to ?? t("unknown")}</strong>
                </div>
              ))}
            </section>
          )}
        </fieldset>
      </div>
      {!batch && warning && <p role="alert" className="px-6 pb-2">{typeof warning === "number" ? t("stepError", { index: warning }) : t(warning)}</p>}
      <footer hidden={batch} className="flex items-center gap-2 border-t border-slate-100 px-6 py-4 max-[560px]:flex-wrap max-[560px]:px-4">
        <button className={`${secondary} mr-auto -ml-2 px-2 text-slate-500 tabular-nums`} onClick={locate} title={item.date ?? t("unscheduled")}>
          <CalendarDays size={15} aria-hidden />
          {item.date ? t("originalDate") : t("unscheduled")}
        </button>
        {move && (
          <fieldset disabled={busy || changed}>
            <ConfirmAction label={t("deleteTask")} title={t("deleteTaskTitle", { title: item.title })}
              description={item.weekly
                ? t("deleteOccurrence", { ...item.weekly, date: item.date ?? t("unscheduled") })
                : t("deleteTaskImpact")}
              cancelLabel={t("cancel")} confirmLabel={t("confirmDeleteTask")}
              onConfirm={async () => setError(await move(item, true))} />
          </fieldset>
        )}
        <Dialog.Close className={`${secondary} px-4 text-slate-600`} disabled={busy}>{t("cancel")}</Dialog.Close>
        <button
          className={`${action} bg-[#3970f5] px-4 text-white shadow-sm enabled:hover:bg-[#2e61df] disabled:opacity-45`}
          disabled={!open || busy || !preview.length}
          onClick={submit}
        >
          {t("saveChanges")}
        </button>
      </footer>
    </Dialog.Popup>
  );
}
