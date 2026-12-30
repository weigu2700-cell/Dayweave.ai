import { familyNoteUpdateSchema, type FamilyNote } from "@dayweave/contracts";
import { Pencil, RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { SyncNote } from "../api/note";
import { Avatar } from "./avatar";
import type { Person } from "./types";
import styles from "./day-rail.module.css";

type NoteProps = {
  people: Person[];
  busy: boolean;
  note?: SyncNote;
  demo: boolean;
  assist: (text: string) => void;
};

export function FamilyNoteCard({ busy, demo, people, assist, note }: NoteProps) {
  const editor = useRef<HTMLTextAreaElement>(null);
  const started = useRef(false);
  const [saved, setSaved] = useState<FamilyNote>();
  const [text, setText] = useState(demo ? "周末去湖边野餐，记得带上风筝，还有外婆的折叠椅。" : "");
  const [pending, setPending] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const author = demo ? people[0] : people.find((person) => person.id === saved?.editorMemberId);
  const dirty = saved && text !== saved.text;
  const disabled = busy || pending || (!demo && !saved);
  const update = familyNoteUpdateSchema.safeParse({ text, version: saved?.version ?? 0 });

  async function sync(write = false) {
    if (!note || pending) {
      return;
    }

    setPending(true);
    setError("");

    try {
      const result = await note(write ? { text, version: saved?.version ?? 0 } : undefined);
      setSaved(result.note);
      setConflict(result.conflict || (!write && !!dirty && saved.version !== result.note.version));

      if (!result.conflict && (write || !dirty)) {
        setText(result.note.text);
      }
    } catch {
      setError(write ? "保存未确认，请核对新版后重试。" : "便签读取失败，请刷新便签。");
    } finally {
      setPending(false);
    }
  }

  const load = useEffectEvent(() => sync());

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      void load();
    }
  }, []);

  return (
    <section className={styles.paper}>
      <div className={styles.cover} />
      <div className="px-[15px] pt-2.5 pb-3">
        <div className="flex items-center gap-1">
          <h3 className="mr-auto text-base font-semibold">家庭便签</h3>
          {note && !conflict && (
            <button aria-label="刷新便签" title="刷新便签" className="size-7 text-slate-500" disabled={pending} onClick={() => sync()}>
              <RefreshCw size={14} className={pending ? "motion-safe:animate-spin" : ""} />
            </button>
          )}
          <button aria-label="编辑便签" title="编辑便签" disabled={disabled}
            className="size-7 text-slate-500" onClick={() => editor.current?.focus()}>
            <Pencil size={15} />
          </button>
        </div>
        <textarea ref={editor} rows={2} aria-label="家庭便签" value={text} disabled={disabled}
          className="my-1 block w-full resize-y text-sm leading-[1.65] text-[#4a4942]"
          placeholder="写下想记住的事…" onChange={(event) => setText(event.target.value)} />
        {error && <p role="alert">{error}</p>}
        {!update.success && <p role="alert">便签限 500 字，请检查内容。</p>}
        {conflict && saved && (
          <div className="mb-2 rounded-md bg-amber-100 p-2 text-sm">
            <strong>家人已更新便签</strong>
            <p className="my-1 whitespace-pre-wrap wrap-anywhere">{saved.text || "便签已清空"}</p>
            <div className="flex gap-4 text-blue-700">
              <button onClick={() => setConflict(false)}>保留草稿</button>
              <button onClick={() => {
                setText(saved.text);
                setConflict(false);
              }}>采用新版</button>
            </div>
          </div>
        )}
        <div className="flex items-center gap-1.5 text-xs text-[#77776f]">
          {author && <Avatar person={author} size={21} />}
          <span className="truncate">{author?.name ?? (saved?.editorMemberId && "其他成员")}</span>
          {dirty && !conflict && (
            <button className={styles.save} disabled={pending || !update.success} onClick={() => sync(true)}>
              {text ? "保存便签" : "确认清空"}
            </button>
          )}
          <button className="ml-auto h-7 shrink-0 gap-1 px-1.5 font-medium text-blue-600" disabled={busy || pending || !text.trim() || !update.success}
            onClick={() => assist(text)}>
            <Sparkles size={13} />转为待办
          </button>
        </div>
      </div>
    </section>
  );
}
