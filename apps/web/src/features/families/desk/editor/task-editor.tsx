import { editableTask, taskEditSchema, type TaskEdit } from "@dayweave/contracts";
import { TaskFields, TaskInput } from "@dayweave/ui/web/task-fields";
import { Dialog } from "@base-ui/react/dialog";
import { ArrowRight, CalendarDays, NotebookPen, Pencil, X } from "lucide-react";
import { useRef, useState } from "react";
import { AdjustmentBar } from "./adjustment-bar";
import type { Item, Person, SuggestEdit } from "../types";
import styles from "./task-editor.module.css";
import motion from "../shared/motion.module.css";

const action = "flex min-h-9 items-center gap-1.5 rounded-lg text-[13px] font-medium";
const secondary = `${action} bg-transparent enabled:hover:bg-slate-100`;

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
    <Dialog.Popup inert={!open} className={`${styles.popup} ${motion.popup}`}>
      <header className="flex items-center justify-between px-6 pt-4">
        <Dialog.Title className="flex items-center gap-2 text-sm font-medium text-slate-600">
          <NotebookPen size={16} aria-hidden />记事详情
        </Dialog.Title>
        <Dialog.Close aria-label="关闭"
          className="-mr-2 grid size-8 min-h-0 place-items-center rounded-lg bg-transparent p-0 text-slate-500 enabled:hover:bg-slate-100"><X size={18} /></Dialog.Close>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <fieldset ref={form} disabled={busy} className="grid min-w-0 gap-4 px-6 pt-2 pb-5">
          <label className={`${styles.title} flex cursor-text items-center gap-2 text-slate-400`}>
            <textarea rows={1} aria-label="记事标题" title={draft.title} placeholder="记事标题" value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            <Pencil size={15} aria-hidden />
          </label>
          <TaskFields
            value={draft}
            assignees={people}
            onChange={(fields) => {
              const next = { ...draft, ...fields };
              setDraft({
                ...next,
                time: next.time ?? null,
                assigneeId: next.assigneeId ?? null,
              });
            }}
          />
          {suggest && <AdjustmentBar draft={draft} change={setDraft} suggest={suggest} />}
          {draft.stepTitles.map((title, index) => (
            <label key={index} className="flex items-center gap-3 text-[13px] [&+label]:-mt-2">
              <span className="w-14 shrink-0 text-slate-500">子项 {index + 1}</span>
              <TaskInput value={title}
                onChange={(event) => setDraft({ ...draft, stepTitles: draft.stepTitles.with(index, event.target.value) })} />
            </label>
          ))}
          {!!preview.length && (
            <section aria-label="变更预览" className={`${motion.preview} grid gap-2 border-t border-slate-100 pt-4 text-[13px] tabular-nums`}>
              <h3 className="mb-1 flex items-center gap-2 font-semibold">
                变更预览 <span className="rounded-md bg-blue-50 px-1.5 text-xs leading-5 text-blue-600">{preview.length}</span>
              </h3>
              {preview.map(([label, from, to]) => (
                <div key={label} className="grid grid-cols-[4.5rem_1fr_2rem_1fr] items-center gap-2 whitespace-pre-wrap text-slate-500 wrap-anywhere">
                  <span>{label}</span>
                  <span>{from ?? "未定"}</span>
                  <ArrowRight className="justify-self-center text-slate-400" size={14} aria-hidden />
                  <strong className="font-medium text-[#3065dd]">{to ?? "未定"}</strong>
                </div>
              ))}
            </section>
          )}
        </fieldset>
      </div>
      {error && <p role="alert" className="px-6 pb-2">{error}</p>}
      <footer className="flex items-center gap-2 border-t border-slate-100 px-6 py-4 max-[560px]:flex-wrap max-[560px]:px-4">
        <button className={`${secondary} mr-auto -ml-2 px-2 text-slate-500 tabular-nums`} onClick={locate} title={item.date ?? "稍后安排"}>
          <CalendarDays size={15} aria-hidden />
          {item.date ? "查看原日程" : "稍后安排"}
        </button>
        <Dialog.Close className={`${secondary} px-4 text-slate-600`} disabled={busy}>取消</Dialog.Close>
        <button
          className={`${action} bg-[#3970f5] px-4 text-white shadow-sm enabled:hover:bg-[#2e61df] disabled:opacity-45`}
          disabled={!open || busy || !preview.length}
          onClick={submit}
        >
          确认修改
        </button>
      </footer>
    </Dialog.Popup>
  );
}
