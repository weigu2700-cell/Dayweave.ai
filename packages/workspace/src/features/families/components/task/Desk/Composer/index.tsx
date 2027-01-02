import type { TaskOverlapIndex } from "@dayweave/contracts/task-overlap";
import { stepLabels, taskLabels } from "../shared/labels";
import type { Message } from "@/lib/i18n/messages";
import { useText } from "@/lib/i18n";
import { Collapsible } from "@base-ui/react/collapsible";
import { Button } from "@base-ui/react/button";
import { maxTaskSteps, createTaskSchema, taskDraftKey, weeklyDates, type CreateTask } from "@dayweave/contracts";
import { AgentIcon } from "@dayweave/ui/web/agent-icon";
import { StepEditor } from "@dayweave/ui/web/step-editor";
import { TaskFields } from "@dayweave/ui/web/task-fields";
import { CalendarDays, Check, LoaderCircle, Plus, RotateCw, Undo2 } from "lucide-react";
import { type SetStateAction, useEffect, useEffectEvent, useRef, useState } from "react";
import type { Category, Person } from "../types";
import { isGenerateKey } from "../shared/generateKey";
import { rotationIssue } from "./RotationPicker";
import { WeeklyField } from "./WeeklyField";
import styles from "./index.module.css";
import motion from "../shared/motion.module.css";

export type Seed = { text: string; category: Category; date: string | null; calendar?: { time?: string; endTime?: string } };
type ManualFields = Partial<Omit<CreateTask, "title">>;
type ComposerProps = {
  overlaps: TaskOverlapIndex;
  seed?: Seed;
  assignees?: Person[];
  busy: boolean;
  generate: (text: string) => Promise<CreateTask | undefined>;
  save: (draft: CreateTask, submissionId: string) => Promise<Pick<CreateTask, "date"> | Message>;
};

const empty: CreateTask = { title: "", category: "其他", date: null };

export function Composer({ overlaps, seed, busy, generate, save, assignees }: ComposerProps) {
  const { t } = useText();
  const input = useRef<HTMLTextAreaElement>(null);
  const revision = useRef(0);
  const [draft, setDraft] = useState<CreateTask>(empty);
  const calendarFields = useRef<ManualFields>({});
  const manual = useRef<ManualFields>({});
  const [undo, setUndo] = useState<CreateTask>();
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState<{ key: string; id: string; message: Message }>();
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Message | "" | number>("");

  function edit(next: SetStateAction<CreateTask>) {
    revision.current++;
    setDraft(next);
    setExpanded(next !== empty);
    setPending(false);
    setError("");
  }

  function changeFields(fields: ManualFields) {
    // 手动清空的字段也要保留，不能被建议或入口默认值填回。
    if (fields.endTime) {
      // 手动选择的区间在撤销生成时也要成对保留。
      fields = { date: draft.date, time: draft.time, ...fields };
    }

    manual.current = { ...manual.current, ...fields };
    edit((current) => ({ ...current, ...fields }));
  }

  async function suggest(source: CreateTask) {
    if (!source.title.trim()) {
      input.current?.focus();
      return;
    }

    const request = ++revision.current;
    setError("");
    setPending(true);
    const result = await generate(source.title).catch(() => undefined);

    if (request !== revision.current) {
      return;
    }

    setPending(false);

    if (!result) {
      setError("generateFailed");
      return;
    }

    setUndo(source);
    edit({ ...result, ...calendarFields.current, ...manual.current });
  }

  const applySeed = useEffectEvent((value: Seed) => {
    if (busy) {
      return;
    }

    if (value.calendar) {
      const editedCategory = manual.current.category && draft.category !== empty.category;

      if (draft.title.trim() || draft.steps?.length || draft.assigneeId || draft.weeklyCount || attempt || undo ||
          (manual.current.date && draft.date) || (manual.current.time && draft.time) || editedCategory) {
        setError("finishDraft");
      } else {
        manual.current = {};
        calendarFields.current = { date: value.date, ...(value.calendar.time && value.calendar) };
        edit({ ...empty, ...calendarFields.current });
      }

      input.current?.focus();
      return;
    }

    if (value.text && draft.title.trim() && value.text !== draft.title) {
      setError("finishDraft");
      input.current?.focus();
      return;
    }

    if (value.text && draft.title.trim()) {
      void suggest(draft);
      return;
    }

    const next = value.text
      ? { ...draft, title: value.text }
      : { ...draft, category: value.category, date: value.date, time: undefined, endTime: undefined, ...calendarFields.current, ...manual.current };
    setUndo(undefined);
    edit(next);
    input.current?.focus();

    if (value.text) {
      void suggest(next);
    }
  });

  useEffect(() => {
    if (seed) {
      const frame = requestAnimationFrame(() => applySeed(seed));
      return () => cancelAnimationFrame(frame);
    }
  }, [seed]);

  const { rotation, weeklyCount: times } = draft;
  const dates = times ? weeklyDates(draft.date, times) : [];
  const parsed = createTaskSchema.safeParse(draft);
  const retry = attempt && parsed.success && attempt.key === taskDraftKey(parsed.data);
  const issue = rotationIssue(draft, assignees, retry && attempt.message === "saveUnconfirmed");
  const feedback = error || (retry && (issue !== "rotationRetry" || !expanded) && attempt.message);
  const label = attempt ? (retry ? "retrySave" : "saveNewTask") : (undo ? "confirmAdd" : "addTask");
  const weeklyLabel = rotation ? "rotationAdd" : "weeklyAdd";
  const saveLabel = times ? t(attempt ? "weeklyAttempt" : weeklyLabel, { action: t(label), times }) : t(label);
  const ready = !!undo || !!attempt || !!times;
  const SaveIcon = retry ? RotateCw : undo ? Check : Plus;

  async function submit() {
    // 原提交允许成员离组后回放，不能把失效成员静默换成其他人。
    if ((times && !dates.length) || (issue && !retry)) {
      setExpanded(true);
      return;
    }

    if (!parsed.success) {
      const [field, index] = parsed.error.issues[0].path;
      setExpanded(true);
      const invalidEnd = draft.endTime && (!draft.time || draft.endTime <= draft.time);
      setError(field === "steps" ? Number(index) + 1 : invalidEnd ? "invalidEnd" : "invalidTask");
      return;
    }

    const submitted = ++revision.current;
    const id = retry ? attempt.id : crypto.randomUUID();
    setError("");
    setSaving(true);
    const result = await save(parsed.data, id);
    setSaving(false);

    if (typeof result === "string") {
      setAttempt({ key: taskDraftKey(parsed.data), id, message: result });
      return;
    }

    setAttempt(undefined);

    if (submitted === revision.current) {
      setUndo(undefined);
      manual.current = {};
      calendarFields.current = {};
      edit(empty);
    }
  }

  return (
    <Collapsible.Root open={expanded} onOpenChange={setExpanded} className={styles.frame} aria-busy={pending}>
      <textarea ref={input} aria-label={t("taskTitle")} rows={1} placeholder={t(assignees ? "planHint" : "demoHint")}
        value={draft.title} onChange={(event) => {
          const title = event.target.value;
          edit((current) => ({ ...current, title }));
        }}
        onKeyDown={(event) => {
          if (isGenerateKey(event)) {
            event.preventDefault();

            if (!pending && !busy && !event.repeat) {
              void suggest(draft);
            }
          }
        }} />
      <Collapsible.Panel data-panel className={motion.reveal} inert={!expanded}>
        <div className={`${styles.options} grid min-w-0 gap-2 px-1.5`}>
          <TaskFields labels={taskLabels(t)} value={draft} assignees={assignees} onChange={changeFields}
            rotationLabel={times ? t("rotateFamily") : undefined} />
          {assignees && (
            <WeeklyField overlaps={overlaps} draft={draft} dates={dates} assignees={assignees}
              issue={issue} changeRotation={(rotation) => changeFields({ rotation })}
              change={(weeklyCount) => changeFields({ weeklyCount, rotation: weeklyCount ? rotation : undefined })} />
          )}
          <StepEditor labels={stepLabels(t, maxTaskSteps)} limit={maxTaskSteps} busy={busy}
            steps={draft.steps?.map((title) => ({ title })) ?? []}
            change={(steps) => changeFields({ steps: steps.length ? steps.map((step) => step.title) : undefined })} />
        </div>
      </Collapsible.Panel>
      {feedback && <p role="alert">{typeof feedback === "number" ? t("stepError", { index: feedback }) : t(feedback)}</p>}
      <div className={`${styles.actions} flex flex-wrap items-center gap-1.5`}>
        <Collapsible.Trigger>
          <CalendarDays size={15} />{expanded ? t("collapseDetails") : t("scheduleCategory")}
        </Collapsible.Trigger>
        {undo && (
          <button onClick={() => {
            edit({ ...undo, ...manual.current });
            setUndo(undefined);
          }}>
            <Undo2 size={15} />{t("undoDraft")}
          </button>
        )}
        <Button className="ml-auto aria-disabled:cursor-wait aria-disabled:opacity-60" data-primary={ready}
          aria-busy={saving} focusableWhenDisabled={saving} disabled={busy || pending} onClick={submit}>
          {saving ? <LoaderCircle size={15} className="motion-safe:animate-spin" /> : <SaveIcon size={15} />}
          {saveLabel}
        </Button>
        <Button aria-label={t("generate")} aria-keyshortcuts="Enter" title={t("generateHint")} data-primary={!ready} disabled={busy || pending} onClick={() => suggest(draft)}>
          {pending ? <LoaderCircle size={15} className="motion-safe:animate-spin" /> : <AgentIcon />}
          {pending ? t("generating") : t("generate")}
        </Button>
      </div>
    </Collapsible.Root>
  );
}
