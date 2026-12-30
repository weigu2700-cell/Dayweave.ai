import { editableTask, taskEditSchema, type TaskEdit } from "@dayweave/contracts";
import { TaskFields } from "@dayweave/ui/web/task-fields";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowRight, CalendarDays, NotebookPen, Pencil, X } from "lucide-react";
import { useRef, useState } from "react";
import { AdjustmentBar, type SuggestEdit } from "./adjustment-bar";
import type { Item, Person } from "./types";
import styles from "./task-editor.module.css";

export type EditTask = (item: Item, draft: TaskEdit) => Promise<string>;

function changes(before: TaskEdit, next: TaskEdit, people: Person[]) {
  function name(id: TaskEdit["assigneeId"]) {
    const person = people.find((member) => member.id === id);

    if (!person) {
      return id ? "成员待刷新" : "待认领";
    }

    return ["待认领", "成员待刷新"].includes(person.name) ? "家人「" + person.name + "」" : person.name;
  }

  const rows = [
    ["标题", before.title, next.title],
    ["分类", before.category, next.category],
    ["日期", before.date, next.date],
    ["时间", before.time, next.time],
    ...next.stepTitles.map((title, index) => [`子项 ${index + 1}`, before.stepTitles[index], title]),
  ].filter(([, from, to]) => from !== to);

  if (before.assigneeId !== next.assigneeId) {
    rows.push(["负责人", name(before.assigneeId), name(next.assigneeId)]);
  }

  return rows;
}

export function TaskEditor({ open, item, people, busy, save, suggest, close, locate }: {
  open: boolean;
  item: Item;
  people: Person[];
  busy: boolean;
  save: EditTask;
  suggest: SuggestEdit | undefined;
  close: () => void;
  locate: () => void;
}) {
  const original = editableTask(item);
  const [draft, setDraft] = useState(original);
  const [error, setError] = useState("");
  const form = useRef<HTMLFieldSetElement>(null);
  const parsed = taskEditSchema.safeParse(draft);
  const preview = changes(original, parsed.data ?? draft, people);

  async function submit() {
    if (!parsed.success) {
      setError("标题和子项各限 1 至 100 字，请核对日期和时间。");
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
    <Dialog.Popup inert={!open} data-desk-popup className={styles.popup}>
      <header className="flex items-center justify-between px-6 pt-4">
        <Dialog.Title className="flex items-center gap-2 text-sm font-medium text-slate-600">
          <NotebookPen size={16} aria-hidden />记事详情
        </Dialog.Title>
        <Dialog.Close className={styles.close} aria-label="关闭"><X size={18} /></Dialog.Close>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <fieldset ref={form} disabled={busy} className={styles.body}>
          <label className={styles.title}>
            <textarea rows={1} aria-label="记事标题" title={draft.title} placeholder="记事标题" value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            <Pencil size={15} aria-hidden />
          </label>
          <div className={styles.fields}>
            <TaskFields value={draft} assignees={people} onChange={(fields) => {
              const next = { ...draft, ...fields };
              setDraft({ ...next, time: next.time ?? null, assigneeId: next.assigneeId ?? null });
            }} />
          </div>
          {suggest && <AdjustmentBar draft={draft} change={setDraft} suggest={suggest} />}
          {draft.stepTitles.map((title, index) => (
            <label key={index} className={styles.step}>
              <span>子项 {index + 1}</span>
              <input value={title}
                onChange={(event) => setDraft({ ...draft, stepTitles: draft.stepTitles.with(index, event.target.value) })} />
            </label>
          ))}
          {!!preview.length && (
            <section aria-label="变更预览" className={styles.preview}>
              <h3>变更预览 <span>{preview.length}</span></h3>
              {preview.map(([label, from, to]) => (
                <div key={label}>
                  <span>{label}</span><span>{from ?? "未定"}</span>
                  <ArrowRight size={14} aria-hidden /><strong>{to ?? "未定"}</strong>
                </div>
              ))}
            </section>
          )}
        </fieldset>
      </div>
      {error && <p role="alert" className="px-6 pb-2">{error}</p>}
      <footer className={styles.actions}>
        <button onClick={locate} title={item.date ?? "稍后安排"}>
          <CalendarDays size={15} aria-hidden />{item.date ? "查看原日程" : "稍后安排"}
        </button>
        <Dialog.Close disabled={busy}>取消</Dialog.Close>
        <button className={styles.primary} disabled={!open || busy || !preview.length} onClick={submit}>确认修改</button>
      </footer>
    </Dialog.Popup>
  );
}
