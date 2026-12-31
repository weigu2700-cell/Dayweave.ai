import type { Message } from "@/lib/i18n/messages";
import { useText } from "@/lib/i18n/language";
import { familyNoteUpdateSchema, type FamilyNote } from "@dayweave/contracts";
import { AgentIcon } from "@dayweave/ui/web/agent-icon";
import { RefreshCw } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { SyncNote } from "../../../../api/note";
import { Avatar } from "../shared/Avatar";
import type { Person } from "../types";
import styles from "@/components/desk/day-rail.module.css";

type NoteProps = {
  people: Person[];
  busy: boolean;
  note?: SyncNote;
  demo: boolean;
  assist: (text: string) => void;
};

export function FamilyNoteCard({ busy, demo, people, assist, note }: NoteProps) {
  const { t } = useText();
  const started = useRef(false);
  const [saved, setSaved] = useState<FamilyNote>();
  const [draft, setText] = useState<string>();
  const text = draft ?? (demo ? t("demoNote") : "");
  const [pending, setPending] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState<Message | "">("");
  const author = demo ? people[0] : people.find((person) => person.id === saved?.editorMemberId);
  const dirty = saved && text !== saved.text;
  const disabled = busy || pending || (!demo && !saved);
  const update = familyNoteUpdateSchema.safeParse({ text, version: saved?.version ?? 0 });

  // 只接收更高版本。核对时用当前输入，不能沿用发请求时的草稿。
  const latest = note?.latest;

  if (latest && !pending && (!saved || latest.version > saved.version)) {
    setSaved(latest);
    setConflict(!!dirty);
    setError("");

    if (!dirty) {
      setText(latest.text);
    }
  }

  async function sync(write = false) {
    if (!note || pending) {
      return;
    }

    setPending(true);
    setError("");

    try {
      const result = await note.transfer(write ? { text, version: saved?.version ?? 0 } : undefined);
      setSaved(result.note);
      setConflict(result.conflict || (!write && !!dirty && saved.version !== result.note.version));

      if (!result.conflict && (write || !dirty)) {
        setText(result.note.text);
      }
    } catch {
      setError(write ? "saveFailed" : "readFailed");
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
          <h3 className="mr-auto text-base font-semibold">{t("note")}</h3>
          {note && <span className="text-xs text-slate-500">{t("familyShared")}</span>}
          {note && !conflict && (
            <button aria-label={t("refreshNote")} title={t("refreshNote")} className="size-7 text-slate-500" disabled={pending} onClick={() => sync()}>
              <RefreshCw size={14} className={pending ? "motion-safe:animate-spin" : ""} />
            </button>
          )}
        </div>
        <textarea rows={2} aria-label={t("note")} value={text} disabled={disabled}
          className="my-1 block w-full resize-y text-sm leading-[1.65] text-[#4a4942]"
          placeholder={t("noteHint")} onChange={(event) => setText(event.target.value)} />
        {error && <p role="alert">{t(error)}</p>}
        {!update.success && <p role="alert">{t("invalidNote")}</p>}
        {conflict && saved && (
          <div className="mb-2 rounded-md bg-amber-100 p-2 text-sm">
            <strong>{t("noteChanged")}</strong>
            <p className="my-1 whitespace-pre-wrap wrap-anywhere">{saved.text || t("cleared")}</p>
            <div className="flex gap-4 text-blue-700">
              <button onClick={() => setConflict(false)}>{t("keepDraft")}</button>
              <button onClick={() => {
                setText(saved.text);
                setConflict(false);
              }}>{t("useLatest")}</button>
            </div>
          </div>
        )}
        <div className="flex items-center gap-1.5 text-xs text-[#77776f]">
          {author && <Avatar person={author} size={21} />}
          <span className="truncate">{author?.name ?? (saved?.editorMemberId && t("otherMember"))}</span>
          {dirty && !conflict && (
            <button className={styles.save} disabled={pending || !update.success} onClick={() => sync(true)}>
              {text ? t("saveNote") : t("clearNote")}
            </button>
          )}
          <button className="ml-auto h-7 shrink-0 gap-1 px-1.5 font-medium text-blue-600" disabled={busy || pending || !text.trim() || !update.success}
            onClick={() => assist(text)}>
            <AgentIcon size={15} />{t("draftNote")}
          </button>
        </div>
      </div>
    </section>
  );
}
