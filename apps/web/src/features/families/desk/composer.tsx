import { maxTaskSteps, createTaskSchema, taskDraftSchema, type CreateTask, type TaskDraft } from "@dayweave/contracts";
import { memberIdSchema } from "@dayweave/contracts/identifiers";
import { StepEditor } from "@dayweave/ui/web/step-editor";
import { ScheduleFields } from "@dayweave/ui/web/schedule-fields";
import { ArrowUp, CalendarDays, LoaderCircle, Sparkles, Undo2 } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Category, Person } from "./types";
import styles from "./composer.module.css";

export type Seed = { text: string; category: Category; date: string | null; generate?: boolean };
type ComposerProps = {
  seed?: Seed;
  assignees?: Person[];
  busy: boolean;
  generate: (text: string) => Promise<TaskDraft | undefined>;
  save: (draft: CreateTask) => Promise<boolean>;
};

const empty: CreateTask = { title: "", category: "其他", date: null };
const categories = taskDraftSchema.shape.category;

export function Composer({ seed, busy, generate, save, assignees }: ComposerProps) {
  const input = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  const [draft, setDraft] = useState<CreateTask>(empty);
  const [steps, setSteps] = useState<string[]>([]);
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
    const parsed = taskDraftSchema.safeParse(result);

    if (!parsed.success) {
      setError("未能生成，请手填或重试。");
      return;
    }

    setUndo(source);
    edit({ ...source, ...parsed.data, date: source.time ? source.date : parsed.data.date });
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

    if (value.generate && draft.title.trim()) {
      void suggest(draft);
      return;
    }

    const next = {
      ...draft,
      title: value.text || draft.title,
      category: value.category,
      date: value.date,
      time: value.date ? draft.time : undefined,
    };
    setUndo(undefined);
    edit(next);
    input.current?.focus();

    if (value.generate && next.title) {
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
    const parsed = createTaskSchema.safeParse({ ...draft, steps: steps.length ? steps : undefined });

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
      setSteps([]);
      edit(empty);
    }
  }

  return (
    <div className={styles.frame}>
      <div className={styles.bar}>
        <button aria-label="智能生成" title="智能生成" disabled={busy || pending} onClick={() => suggest(draft)}>
          {pending ? <LoaderCircle size={17} className="motion-safe:animate-spin" /> : <Sparkles size={17} fill="currentColor" />}
        </button>
        <input ref={input} aria-label="记事标题" placeholder="添加安排，或用一句话说说你的计划…"
          value={draft.title} onChange={(event) => edit({ ...draft, title: event.target.value })} />
        {!draft.title && (
          <button className={styles.example} onClick={() => edit({ ...draft, title: "明天去超市买牛奶和面包" })}>
            试个例子
          </button>
        )}
        <button aria-label="日期和分类" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <CalendarDays size={17} />
        </button>
        <button aria-label="添加记事" title="添加记事" disabled={busy || pending} onClick={submit}>
          <ArrowUp size={17} />
        </button>
      </div>
      {expanded && (
        <div className={styles.options}>
          <ScheduleFields value={draft} onChange={({ date, time }) => edit({ ...draft, date, time: time ?? undefined })} />
          <select aria-label="分类" value={draft.category}
            onChange={(event) => edit({ ...draft, category: categories.parse(event.target.value) })}>
            {categories.options.map((name) => <option key={name}>{name}</option>)}
          </select>
          {assignees && (
            <select aria-label="负责人" className="max-w-44" value={draft.assigneeId ?? ""}
              onChange={(event) => edit({ ...draft, assigneeId: memberIdSchema.safeParse(event.target.value).data })}>
              <option value="">待认领</option>
              {assignees.map((p, i) => <option key={p.id} value={p.id}>{p.name}{i === 0 && "（我）"}</option>)}
            </select>
          )}
          {undo && (
            <button onClick={() => {
              edit(undo);
              setUndo(undefined);
            }}>
              <Undo2 size={15} />撤销生成
            </button>
          )}
          <StepEditor limit={maxTaskSteps} steps={steps} busy={busy} change={(next) => {
            setSteps(next);
            setError("");
          }} />
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
