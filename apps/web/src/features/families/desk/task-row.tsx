import { Checkbox } from "@base-ui/react/checkbox";
import { Check, ChevronRight, TriangleAlert } from "lucide-react";
import { Avatar } from "./avatar";
import type { Item } from "./types";
import styles from "./task-tiles.module.css";

type RowProps = {
  item: Item;
  busy: boolean;
  demo: boolean;
  change: (task: Item, done: boolean) => void;
  inspect: (task: Item) => void;
  step: (task: Item, index: number) => void;
};

function Tick({ title, done, busy, toggle }: {
  title: string;
  done: boolean;
  busy: boolean;
  toggle: (checked: boolean) => void;
}) {
  return (
    <Checkbox.Root aria-label={title} checked={done} disabled={busy} onCheckedChange={toggle}
      className={`grid size-4 flex-none place-items-center ${styles.tick}`}
    >
      <Checkbox.Indicator><Check size={12} aria-hidden /></Checkbox.Indicator>
    </Checkbox.Root>
  );
}

export function TaskRow({ item, busy, demo, change, inspect, step }: RowProps) {
  return (
    <li className={styles.item}>
      <div className="flex items-center gap-2.5">
        <label className={styles.line}>
          <Tick title={item.title} done={item.completed} busy={busy} toggle={(done) => change(item, done)} />
          <span className="truncate" title={item.title}>{item.title}</span>
          <time className="ml-auto shrink-0 text-xs text-[#707889] tabular-nums">{item.time ?? item.date}</time>
        </label>
        {demo && (
          <button className="w-6 shrink-0 text-xs" onClick={() => inspect(item)} aria-label={`查看${item.title}`}>
            {item.person ? <Avatar person={item.person} size={24} /> : "认领"}
          </button>
        )}
      </div>
      {item.conflict && !item.completed && (
        <div className="ml-6 flex items-center gap-1 pb-1.5 text-xs text-[#985a32]">
          <TriangleAlert size={14} aria-hidden />{item.conflict}
          <button className="min-h-[21px] shrink-0 text-blue-600" onClick={() => inspect(item)}>
            查看方案<ChevronRight size={12} aria-hidden />
          </button>
        </div>
      )}
      {!!item.steps?.length && (
        <div className={`grid grid-cols-2 gap-[3px] rounded-[10px] ${styles.steps}`}>
          {item.steps.map(({ title, done }, index) => (
            <label className={styles.line} key={index}>
              <Tick title={title} done={done} busy={busy} toggle={() => step(item, index)} />
              <span className="truncate" title={title}>{title}</span>
            </label>
          ))}
        </div>
      )}
    </li>
  );
}
