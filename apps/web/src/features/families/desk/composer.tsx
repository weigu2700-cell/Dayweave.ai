import { taskDraftSchema, type TaskDraft } from "@dayweave/contracts";
import { ArrowUp, CalendarDays, LoaderCircle, Sparkles, Undo2 } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Category } from "./types";
import styles from "./composer.module.css";

export type Seed = { text: string; category: Category; date: string | null; generate?: boolean };
type ComposerProps = {
  seed?: Seed;
  busy: boolean;
  generate: (text: string) => Promise<TaskDraft | undefined>;
  save: (draft: TaskDraft) => Promise<boolean>;
};

const empty: TaskDraft = { title: "", category: "其他", date: null };
const categories = taskDraftSchema.shape.category;

export function Composer({ seed, busy, generate, save }: ComposerProps) {
  const input = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  const [draft, setDraft] = useState<TaskDraft>(empty);
  const [undo, setUndo] = useState<TaskDraft>();
  const [expanded, setExpanded] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function edit(next: TaskDraft) {
    revision.current++;
    setDraft(next);
    setExpanded(next !== empty);
    setPending(false);
    setError("");
  }

  async function suggest(source: TaskDraft) {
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
    edit(parsed.data);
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

    const next = { title: value.text || draft.title, category: value.category, date: value.date };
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
    const parsed = taskDraftSchema.safeParse(draft);

    if (!parsed.success) {
      setError("标题限 1 至 100 字，日期可留空。");
      return;
    }

    const submitted = ++revision.current;
    const saved = await save(parsed.data);

    if (saved && submitted === revision.current) {
      setUndo(undefined);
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
          <input type="date" aria-label="安排日期" min="0001-01-01" max="9999-12-31"
            value={draft.date ?? ""} onChange={(event) => edit({ ...draft, date: event.target.value || null })} />
          <select aria-label="分类" value={draft.category}
            onChange={(event) => edit({ ...draft, category: categories.parse(event.target.value) })}>
            {categories.options.map((name) => <option key={name}>{name}</option>)}
          </select>
          {undo && (
            <button onClick={() => {
              edit(undo);
              setUndo(undefined);
            }}>
              <Undo2 size={15} />撤销生成
            </button>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
