import { editableTask, taskEditSchema, type TaskEdit } from "@dayweave/contracts";
import { TaskFields } from "@dayweave/ui/web/task-fields";
import { ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import { AdjustmentBar, type SuggestEdit } from "./adjustment-bar";
import type { Item, Person } from "./types";
import styles from "./composer.module.css";

export type EditTask = (item: Item, draft: TaskEdit) => Promise<string>;

function changes(before: TaskEdit, next: TaskEdit, people: Person[]) {
  function name(id: TaskEdit["assigneeId"]) {
    const person = people.find((member) => member.id === id);
    return person ? "家人「" + person.name + "」" : id ? "成员待刷新" : "待认领";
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

export function TaskEditor({ item, people, busy, save, suggest, close }: {
  item: Item;
  people: Person[];
  busy: boolean;
  save: EditTask;
  suggest: SuggestEdit | undefined;
  close: () => void;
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
    <fieldset ref={form} disabled={busy} className="grid min-w-0 gap-3">
      {suggest && <AdjustmentBar draft={draft} change={setDraft} suggest={suggest} />}
      <input aria-label="记事标题" className="mt-0 h-10 border-slate-200 font-semibold" value={draft.title}
        onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
      <div className={styles.options}>
        <TaskFields value={draft} assignees={people} onChange={(fields) => {
          const next = { ...draft, ...fields };
          setDraft({ ...next, time: next.time ?? null, assigneeId: next.assigneeId ?? null });
        }} />
      </div>
      {draft.stepTitles.map((title, index) => (
        <label key={index} className="flex items-center gap-3 text-slate-500">
          <span className="shrink-0">子项 {index + 1}</span>
          <input className="mt-0 h-9 min-w-0 border-slate-200 text-sm text-slate-800" value={title}
            onChange={(event) => setDraft({ ...draft, stepTitles: draft.stepTitles.with(index, event.target.value) })} />
        </label>
      ))}
      {!!preview.length && (
        <section aria-label="变更预览" className="grid gap-2 rounded-xl bg-blue-50 p-3 text-sm">
          {preview.map(([label, from, to]) => (
            <div key={label} className="grid grid-cols-[4rem_1fr_auto_1fr] items-center gap-2 wrap-anywhere">
              <span>{label}</span><span className="text-slate-500">{from ?? "未定"}</span>
              <ArrowRight size={14} aria-hidden /><strong className="text-blue-700">{to ?? "未定"}</strong>
            </div>
          ))}
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="bg-blue-600 text-white enabled:hover:bg-blue-700" disabled={!preview.length} onClick={submit}>
        确认修改
      </button>
    </fieldset>
  );
}
