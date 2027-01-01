import { Fragment, useRef, useState } from "react";
import type { Message } from "@/lib/i18n/messages";
import { useText } from "@/lib/i18n";
import { Dialog } from "@base-ui/react/dialog";
import { TaskInput } from "@dayweave/ui/web/schedule-fields";
import { Tick } from "@dayweave/ui/web/tick";
import { ArrowRight, RotateCw } from "lucide-react";
import type { useTaskBoard } from "../../../../hooks/useTaskBoard";
import { taskOverlapIndex } from "@dayweave/contracts/task-overlap";
import { OverlapNotice } from "../shared/OverlapNotice";
import type { Item } from "../types";
import motion from "../shared/motion.module.css";

export type Retime = ReturnType<typeof useTaskBoard>["actions"]["retime"];
type Props = {
  item: Item;
  weekly: NonNullable<Item["weekly"]>;
  items: Item[];
  following: boolean;
  initialTime: string | null;
  busy: boolean;
  save: Retime;
  close: () => void;
};

function previewOverlaps(items: Item[], selected: Item[], time: string | null) {
  if (!time || !selected.length) {
    return;
  }

  // 曾单独改期的两次安排可能在同一天，必须一起移到新钟点再判断。
  const versions = new Map(selected.map((row) => [row.taskId, row.version]));
  const changes = new Map<string, Item>();

  const projected = items.map((task) => {
    if (versions.get(task.taskId) !== task.version) {
      return task;
    }

    const next = { ...task, time };
    changes.set(task.taskId, next);
    return next;
  });

  const index = taskOverlapIndex(projected);

  return (row: Item) => {
    const next = changes.get(row.taskId);
    return next ? index.others(next) : [];
  };
}

export function WeeklyTime({ item, weekly, items, following, initialTime, busy, save, close }: Props) {
  const { t } = useText();
  const submitButton = useRef<HTMLButtonElement>(null);
  const [time, setTime] = useState(initialTime);
  const [error, setError] = useState<Message | "">("");

  function snapshot() {
    return items.filter((task) => task.weekly?.seriesId === weekly.seriesId && task.date && !task.completed)
      .sort((a, b) => (a.weekly?.index ?? 0) - (b.weekly?.index ?? 0));
  }

  // 同步不替换正在核对的版本，也不把刚恢复的安排加入选择。
  const [rows, setRows] = useState(snapshot);
  const [choices, setChoices] = useState<Record<string, boolean>>({});
  const visible = rows.filter((task) => !following || (task.weekly?.index ?? 0) >= weekly.index);
  const selected = visible.filter((task) => (task.time ?? null) !== time && (choices[task.taskId] ?? task.version === 1));

  const invalidEnd = selected.some((row) => row.endTime && (!time || row.endTime <= time));
  const conflicts = previewOverlaps(items, selected, time);

  async function submit() {
    const failure = await save(selected, time);

    // 等待期间用户可能已切到家庭管理，旧响应只能操作原来的编辑弹窗。
    if (!submitButton.current) {
      return;
    }

    if (failure) {
      setError(failure);
    } else {
      close();
    }
  }

  function review() {
    const latest = snapshot();
    const current = new Map(rows.map((row) => [row.taskId, row.version]));
    // 核对时保留未变动行的手动选择，新增或已改动的安排须重新勾选。
    const next = { ...choices };

    for (const row of latest) {
      if (current.get(row.taskId) !== row.version) {
        next[row.taskId] = false;
      }
    }

    setRows(latest);
    setChoices(next);
    setError("");
  }

  return (
    <>
      <div className="flex items-center gap-4 px-6 py-4">
        <strong className="min-w-0 flex-1 truncate text-lg" title={item.title}>{item.title}</strong>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-600">
          {t("newTime")}
          <span className="w-32">
            <TaskInput type="time" aria-label={t("scheduleTime")} disabled={busy} value={time ?? ""}
              onChange={(event) => setTime(event.target.value || null)} />
          </span>
        </label>
        <button className="min-h-9 rounded-lg bg-transparent px-2 text-xs font-medium text-blue-700 enabled:hover:bg-blue-50 disabled:text-slate-400" disabled={busy || !time}
          onClick={() => setTime(null)}>{t("clearTime")}</button>
      </div>
      <div className={`${motion.preview} min-h-0 overflow-auto px-5 pb-4 text-[13px] tabular-nums`}>
        {!visible.length && <p className="p-4 text-center text-slate-500">{t("noOccurrences")}</p>}
        {visible.map((row) => {
          const checked = selected.includes(row);
          const same = (row.time ?? null) === time;
          const name = row.person?.name ?? t("unassigned");
          const label = [row.weekly?.index, row.date, row.title, name].join(" · ");

          return (
            <Fragment key={row.taskId}>
              <label className={`mb-1 flex min-h-12 items-center gap-3 rounded-lg px-3 py-1 transition-colors ${checked ? "bg-blue-50" : "hover:bg-slate-50"} ${same ? "text-slate-500" : "cursor-pointer"}`}>
                <Tick done={checked} busy={busy || same} title={label}
                  toggle={(value) => setChoices((current) => ({ ...current, [row.taskId]: value }))}
                  className="rounded-[5px] border border-slate-300 bg-white text-white aria-checked:border-blue-600 aria-checked:bg-blue-600 disabled:bg-slate-100" />
                <span className="w-4 text-center text-xs text-slate-500">{row.weekly?.index}</span>
                <span className="min-w-0 flex-1">
                  {row.date}
                  {row.version > 1 && <span className="ml-2 rounded bg-amber-50 px-1 text-xs text-amber-800">{t("modifiedTime")}</span>}
                  {row.title !== item.title && <span className="block truncate text-xs" title={row.title}>{row.title}</span>}
                </span>
                <span className="w-20 truncate" title={name}>{name}</span>
                <span className="w-24 text-right text-xs text-slate-500">{row.time ?? t("allDay")}{row.endTime && `–${row.endTime}`}</span>
                <ArrowRight aria-hidden size={14} className="text-slate-400" />
                <span className={`w-24 truncate text-xs ${checked ? "font-medium text-blue-700" : "text-slate-500"}`}>
                  {checked ? time ?? t("allDay") : t("unchangedTime")}{checked && time && row.endTime && `–${row.endTime}`}
                </span>
              </label>
              {checked && conflicts && <OverlapNotice tasks={conflicts(row)} name={name} date={row.date ?? undefined} />}
            </Fragment>
          );
        })}
      </div>
      {invalidEnd && <p role="alert" className="px-6 text-amber-900">{t("invalidEnd")}</p>}
      {selected.some((row) => row.handoffTo) && <p className="px-6 pb-2 text-xs text-amber-800">{t("handoffEnds")}</p>}
      {error && <p role="alert" className="px-6 pb-2">{t(error)}</p>}
      <footer className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 text-sm font-medium">
        {error === "weeklyConflict" && <button disabled={busy} className="mr-auto flex min-h-9 items-center gap-1 rounded-lg bg-blue-50 px-3 font-medium text-blue-700 enabled:hover:bg-blue-100" onClick={review}>
          <RotateCw size={14} />{t("refreshSeries")}
        </button>}
        <Dialog.Close disabled={busy} className="min-h-9 rounded-lg bg-transparent px-3 py-2 font-medium text-slate-600 enabled:hover:bg-slate-50">{t("cancel")}</Dialog.Close>
        <button className="min-h-9 rounded-lg bg-[#3970f5] px-4 py-2 font-medium text-white shadow-sm enabled:hover:bg-[#2e61df] disabled:opacity-45"
          ref={submitButton} disabled={busy || invalidEnd || !selected.length || error === "weeklyConflict"} onClick={submit}>
          {t("saveTimes", { count: selected.length })}
        </button>
      </footer>
    </>
  );
}
