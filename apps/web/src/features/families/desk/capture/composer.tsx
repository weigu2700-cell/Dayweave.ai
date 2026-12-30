import { Collapsible } from "@base-ui/react/collapsible";
import { Button } from "@base-ui/react/button";
import { maxTaskSteps, createTaskSchema, type CreateTask } from "@dayweave/contracts";
import { AgentIcon } from "@dayweave/ui/web/agent-icon";
import { StepEditor } from "@dayweave/ui/web/step-editor";
import { TaskFields } from "@dayweave/ui/web/task-fields";
import { CalendarDays, Check, LoaderCircle, Plus, Undo2 } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Category, Person } from "../types";
import { isGenerateKey } from "../shared/generate-key";
import styles from "./composer.module.css";
import motion from "../shared/motion.module.css";

export type Seed = { text: string; category: Category; date: string | null };
type ManualFields = Partial<Omit<CreateTask, "title">>;
type ComposerProps = {
  seed?: Seed;
  assignees?: Person[];
  busy: boolean;
  generate: (text: string) => Promise<CreateTask | undefined>;
  save: (draft: CreateTask) => Promise<boolean>;
};

const empty: CreateTask = { title: "", category: "其他", date: null };

export function Composer({ seed, busy, generate, save, assignees }: ComposerProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const revision = useRef(0);
  const [draft, setDraft] = useState<CreateTask>(empty);
  const manual = useRef<ManualFields>({});
  const [undo, setUndo] = useState<CreateTask>();
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function edit(next: CreateTask) {
    revision.current++;
    setDraft(next);
    setExpanded(next !== empty);
    setPending(false);
    setError("");
  }

  function changeFields(fields: ManualFields) {
    // 手动清空的字段也要保留，不能被建议或入口默认值填回。
    manual.current = { ...manual.current, ...fields };
    edit({ ...draft, ...fields });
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
      setError("未能生成，请手填或重试。");
      return;
    }

    setUndo(source);
    edit({ ...result, ...manual.current });
  }

  const applySeed = useEffectEvent((value: Seed) => {
    if (busy) {
      return;
    }

    if (value.text && draft.title.trim() && value.text !== draft.title) {
      setError("请先保存或清空当前草稿。");
      input.current?.focus();
      return;
    }

    if (value.text && draft.title.trim()) {
      void suggest(draft);
      return;
    }

    const next = value.text
      ? { ...draft, title: value.text }
      : { ...draft, category: value.category, date: value.date, time: undefined, ...manual.current };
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

  async function submit() {
    const parsed = createTaskSchema.safeParse(draft);

    if (!parsed.success) {
      const [field, index] = parsed.error.issues[0].path;
      setExpanded(true);
      setError(field === "steps" ? `子项 ${Number(index) + 1} 限 1 至 100 字。` : "标题限 1 至 100 字，日期可留空。");
      return;
    }

    const submitted = ++revision.current;
    const saved = await save(parsed.data);

    if (saved && submitted === revision.current) {
      setUndo(undefined);
      manual.current = {};
      edit(empty);
    }
  }

  return (
    <Collapsible.Root open={expanded} onOpenChange={setExpanded} className={styles.frame} aria-busy={pending}>
      <textarea ref={input} aria-label="记事标题" rows={1} placeholder="说说你的计划，比如明晚六点去超市买牛奶和面包"
        value={draft.title} onChange={(event) => edit({ ...draft, title: event.target.value })}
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
          <TaskFields value={draft} assignees={assignees} onChange={changeFields} />
          <StepEditor limit={maxTaskSteps} steps={draft.steps ?? []} busy={busy}
            change={(steps) => changeFields({ steps: steps.length ? steps : undefined })} />
        </div>
      </Collapsible.Panel>
      {error && <p role="alert">{error}</p>}
      <div className={`${styles.actions} flex flex-wrap items-center gap-1.5`}>
        <Collapsible.Trigger>
          <CalendarDays size={15} />{expanded ? "收起详情" : "日期和分类"}
        </Collapsible.Trigger>
        {undo && (
          <button onClick={() => {
            edit({ ...undo, ...manual.current });
            setUndo(undefined);
          }}>
            <Undo2 size={15} />撤销生成
          </button>
        )}
        <Button className="ml-auto" data-primary={!!undo} disabled={busy || pending} onClick={submit}>
          {undo ? <Check size={15} /> : <Plus size={15} />}{undo ? "确认添加" : "添加记事"}
        </Button>
        <Button aria-label="智能生成" aria-keyshortcuts="Enter" title="智能生成（Enter）" data-primary={!undo} disabled={busy || pending} onClick={() => suggest(draft)}>
          {pending ? <LoaderCircle size={15} className="motion-safe:animate-spin" /> : <AgentIcon />}
          {pending ? "生成中…" : "智能生成"}
        </Button>
      </div>
    </Collapsible.Root>
  );
}
