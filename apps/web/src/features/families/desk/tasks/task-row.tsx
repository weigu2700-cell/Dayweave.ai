import { Tick } from "@dayweave/ui/web/tick";
import { TriangleAlert } from "lucide-react";
import { Avatar } from "../shared/avatar";
import type { Item } from "../types";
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
      <div className={`${styles.row} -mx-1 flex items-center gap-1 rounded-lg px-1`}>
        <label className={styles.line}>
          <Tick className={styles.tick} title={item.title} done={item.completed} busy={busy} toggle={(done) => change(item, done)} />
          <span className="line-clamp-2 wrap-anywhere" title={item.title}>{item.title}</span>
        </label>
        <button className={`${styles.schedule} min-h-8 shrink-0 gap-2 px-1 text-xs text-[#555f71] tabular-nums`} aria-label={`编辑记事：${item.title}`} onClick={() => inspect(item)}
          aria-description={`${item.time ?? item.date ?? "待安排"}，负责人：${item.person?.name ?? "待认领"}`}>
          <span>{item.time ?? item.date ?? "待安排"}</span>
          <span title={`${item.title}的负责人：${item.person?.name ?? "待认领"}`}>
            {item.person ? <Avatar person={item.person} size={24} /> : "认领"}
          </span>
        </button>
      </div>
      {item.conflict && !item.completed && (
        <div className="ml-6 flex items-center gap-1 pb-1.5 text-xs text-[#985a32]">
          <TriangleAlert size={14} aria-hidden />{item.conflict}
        </div>
      )}
      {!!item.steps?.length && (
        <div className={`mt-0.5 mb-[5px] grid grid-cols-2 gap-[3px] bg-[#ffffff82] px-[9px] py-[7px] rounded-[10px] ${styles.steps}`}>
          <div className="col-span-full flex items-center justify-between px-1 text-xs font-medium tabular-nums">
            子清单<span>{item.steps.filter((step) => step.done).length} / {item.steps.length}</span>
          </div>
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
