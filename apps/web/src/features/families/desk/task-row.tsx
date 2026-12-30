import { Tick } from "@dayweave/ui/web/tick";
import { ChevronRight, Pencil, TriangleAlert } from "lucide-react";
import { Avatar } from "./avatar";
import type { Item } from "./types";
import styles from "./task-tiles.module.css";

type RowProps = {
  item: Item;
  busy: boolean;
  change: (task: Item, done: boolean) => void;
  inspect: (task: Item) => void;
  step: (task: Item, index: number, done: boolean) => void;
};

export function TaskRow({ item, busy, change, inspect, step }: RowProps) {
  return (
    <li className={styles.item}>
      <div className={styles.row}>
        <label className={styles.line}>
          <Tick className={styles.tick} title={item.title} done={item.completed} busy={busy} toggle={(done) => change(item, done)} />
          <span className="line-clamp-2 wrap-anywhere" title={item.title}>{item.title}</span>
        </label>
        <button className="size-7 shrink-0 text-slate-500" disabled={busy}
          aria-label={`编辑记事：${item.title}`} onClick={() => inspect(item)}>
          <Pencil size={14} />
        </button>
        <button className="min-h-8 shrink-0 px-1 text-xs text-[#555f71] tabular-nums"
          aria-label={`调整安排：${item.title}`} onClick={() => inspect(item)}>
          {item.time ?? item.date ?? "待安排"}
        </button>
        <button className="size-8 shrink-0 text-xs" disabled={busy} onClick={() => inspect(item)}
          aria-label={`${item.title}的负责人：${item.person?.name ?? "待认领"}`}>
          {item.person ? <Avatar person={item.person} size={24} /> : "认领"}
        </button>
      </div>
      {item.conflict && !item.completed && (
        <div className="ml-6 flex items-center gap-1 pb-1.5 text-xs text-[#985a32]">
          <TriangleAlert size={14} aria-hidden />{item.conflict}
          <button className="min-h-7 shrink-0 text-blue-600" disabled={busy} onClick={() => inspect(item)}>
            查看方案<ChevronRight size={12} aria-hidden />
          </button>
        </div>
      )}
      {!!item.steps?.length && (
        <div className={`grid grid-cols-2 gap-[3px] rounded-[10px] ${styles.steps}`}>
          {item.steps.map(({ title, done }, index) => (
            <label className={styles.line} key={index}>
              <Tick className={styles.tick} title={title} done={done} busy={busy} toggle={(checked) => step(item, index, checked)} />
              <span className="line-clamp-2 wrap-anywhere" title={title}>{title}</span>
            </label>
          ))}
        </div>
      )}
    </li>
  );
}
