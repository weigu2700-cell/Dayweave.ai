import type { TaskEdit } from "@dayweave/contracts";
import { ChevronDown, ChevronUp, ListPlus, X } from "lucide-react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { TaskInput } from "./task-field";

type Props = {
  labels: {
    checklist: string;
    add: string;
    full: string;
    item: (index: number) => string;
    remove: (index: number) => string;
    up: (index: number) => string;
    down: (index: number) => string;
  };
  steps: TaskEdit["steps"];
  limit: number;
  busy: boolean;
  sortable?: boolean;
  invalidItem?: number;
  listRef?: (node: HTMLDivElement | null) => void;
  change: (steps: TaskEdit["steps"]) => void;
};

const icon = "grid size-8 min-h-8 shrink-0 place-items-center rounded-lg bg-transparent p-0 text-slate-500 disabled:opacity-30";
const arrow = `${icon} enabled:hover:bg-blue-50 enabled:hover:text-blue-700`;

export function StepEditor({ labels, limit, steps, busy, sortable, invalidItem, listRef, change }: Props) {
  const full = steps.length >= limit;
  const add = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const focus = useRef<number | null>(null);
  // 本地新增项也要跟随排序保留输入框，但临时标识不进入提交数据。
  const [keys, setKeys] = useState<string[]>([]);
  const rows = steps.map((step, i) => ({ step, key: step.stepId ?? keys[i] ?? String(i) }));

  const attachList = useCallback((node: HTMLDivElement | null) => {
    list.current = node;
    listRef?.(node);
  }, [listRef]);

  useLayoutEffect(() => {
    if (focus.current !== null) {
      const input = list.current?.querySelectorAll("input")[focus.current];
      (input ?? add.current)?.focus();
      input?.scrollIntoView({ block: "nearest" });
      focus.current = null;
    }
  }, [keys]);

  function update(next: typeof rows, index: number) {
    focus.current = Math.min(index, next.length - 1);
    setKeys(next.map((row) => row.key));
    change(next.map((row) => row.step));
  }

  function move(from: number, to: number) {
    if (to >= 0 && to < rows.length) {
      const next = [...rows];
      [next[from], next[to]] = [next[to], next[from]];
      update(next, to);
    }
  }

  const addButton = (
    <button ref={add} disabled={busy || full} onClick={() => update([...rows, { step: { title: "" }, key: crypto.randomUUID() }], rows.length)}
      className="inline-flex min-h-8 items-center gap-1.5 justify-self-start rounded-lg bg-transparent px-2 text-[13px] font-medium text-blue-600 enabled:hover:bg-blue-50">
      <ListPlus size={16} aria-hidden />{full ? labels.full : labels.add}
    </button>
  );

  return (
    <>
      {sortable ? (
        <div className="flex items-center justify-between border-t border-slate-100 pt-2">
          <span className="text-sm font-medium">{labels.checklist} <span className="ml-1 text-xs text-slate-500 tabular-nums">{steps.length}/{limit}</span></span>
          {addButton}
        </div>
      ) : addButton}
      {!!steps.length && (
        <div ref={attachList} className={sortable ? "grid min-w-0 gap-2" : "grid max-h-48 w-full gap-1 overflow-y-auto"}>
          {rows.map(({ step, key }, index) => (
            <div key={key} className="flex min-w-0 items-center gap-1">
              {sortable && <span className="w-6 text-center text-xs text-slate-500 tabular-nums">{index + 1}</span>}
              <TaskInput data-step={index} aria-label={labels.item(index + 1)} disabled={busy} value={step.title} placeholder={labels.item(index + 1)}
                aria-invalid={invalidItem === index + 1} aria-keyshortcuts={sortable ? "Alt+ArrowUp Alt+ArrowDown" : undefined}
                onChange={(event) => change(steps.map((row, i) => i === index ? { ...row, title: event.target.value } : row))}
                onKeyDown={(event) => {
                  if (sortable && event.altKey && !event.nativeEvent.isComposing && ["ArrowUp", "ArrowDown"].includes(event.key)) {
                    event.preventDefault();
                    move(index, index + (event.key === "ArrowUp" ? -1 : 1));
                  }
                }} />
              {sortable && (
                <>
                  <button className={arrow} disabled={busy || index === 0} aria-label={labels.up(index + 1)}
                    title={`${labels.up(index + 1)} (Alt + ↑)`} onClick={() => move(index, index - 1)}><ChevronUp size={16} /></button>
                  <button className={arrow} disabled={busy || index === rows.length - 1} aria-label={labels.down(index + 1)}
                    title={`${labels.down(index + 1)} (Alt + ↓)`} onClick={() => move(index, index + 1)}><ChevronDown size={16} /></button>
                </>
              )}
              <button className={`${icon} enabled:hover:bg-rose-50 enabled:hover:text-danger`} aria-label={labels.remove(index + 1)}
                title={labels.remove(index + 1)} disabled={busy}
                onClick={() => update(rows.filter((_, i) => i !== index), index)}>
                <X size={15} aria-hidden />
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
