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
import { useState } from "react";
import type { Person } from "../types";
import { useComposerDraft, type Seed } from "./useComposerDraft";
import { isGenerateKey } from "../shared/generateKey";
import { rotationIssue } from "./RotationPicker";
import { WeeklyField } from "./WeeklyField";
import styles from "./index.module.css";
import motion from "../shared/motion.module.css";

export type { Seed } from "./useComposerDraft";

type ComposerProps = {
  overlaps: TaskOverlapIndex;
  seed?: Seed;
  assignees?: Person[];
  busy: boolean;
  generate: (text: string) => Promise<CreateTask | undefined>;
  save: (draft: CreateTask, submissionId: string) => Promise<Pick<CreateTask, "date"> | Message>;
};

export function Composer({ overlaps, seed, busy, generate, save, assignees }: ComposerProps) {
  const { t } = useText();
  const [saving, setSaving] = useState(false);
  const {
    input, draft, edit, changeFields, suggest, undo, expanded, setExpanded,
    attempt, setAttempt, pending, error, setError, beginSubmission,
  } = useComposerDraft(seed, busy, generate);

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

    const clearSubmittedDraft = beginSubmission();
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

    clearSubmittedDraft();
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
          <button onClick={undo}>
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
