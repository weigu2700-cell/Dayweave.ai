import { categoryNames as names } from "@dayweave/ui";
import { CategoryIcon } from "@dayweave/ui/web/category-icon";
import { ChevronDown, ChevronRight, Plus, Sparkles } from "lucide-react";
import { useState } from "react";
import { TaskRow } from "./task-row";
import type { Category, Item } from "./types";
import styles from "./task-tiles.module.css";

const themes = {
  孩子: { color: styles.child, action: "协调接送" },
  家务: { color: styles.home, action: "建议分工" },
  采购: { color: styles.shop, action: "补全采购清单" },
  出游: { color: styles.trip, action: "规划周末" },
  其他: { color: styles.other, action: "整理记事" },
};

type TileProps = {
  items: Item[];
  busy: boolean;
  list: boolean;
  category?: Category;
  add: (category: Category) => void;
  assist: (category: Category) => void;
  change: (task: Item, done: boolean) => void;
  inspect: (task: Item) => void;
  step: (task: Item, index: number, done: boolean) => void;
  demo: boolean;
};

function TaskTile({ category, items, add, assist, ...actions }: TileProps & { category: Category }) {
  const [collapsed, setCollapsed] = useState(false);
  const { color, action } = themes[category];
  const Disclosure = collapsed ? ChevronRight : ChevronDown;
  const remaining = items.filter((item) => !item.completed).length;
  const steps = items.flatMap((item) => item.steps ?? []);
  const label = (collapsed ? "展开" : "收起") + names[category];

  return (
    <section aria-label={names[category]} className={`${styles.tile} ${color} ${collapsed ? "self-start" : ""}`}>
      <header className="flex min-h-[35px] items-center gap-[3px]">
        <CategoryIcon category={category} size={22} />
        <h2 className="mx-1.5 text-base text-[#282f3c]">{names[category]}</h2>
        <span className="mr-auto rounded-md bg-white/65 px-1.5 text-xs leading-5 font-medium tabular-nums">{remaining}</span>
        <button aria-label={`添加${category}记事`} onClick={() => add(category)}>
          <Plus aria-hidden size={17} strokeWidth={1.5} />
        </button>
        <button aria-label={label} title={label} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
          <Disclosure aria-hidden size={16} />
        </button>
      </header>
      {!collapsed && (
        <>
          <ul className="my-2 min-h-[84px] flex-1">
            {items.map((item) => <TaskRow key={item.taskId} item={item} {...actions} />)}
            {!items.length && (
              <li>
                <button className={styles.empty} onClick={() => add(category)}>
                  <Plus aria-hidden size={15} /> 添加安排
                </button>
              </li>
            )}
          </ul>
          <footer className={styles.footer}>
            <button onClick={() => assist(category)}>
              <Sparkles aria-hidden size={13} fill="currentColor" />
              {actions.demo ? action : `生成${category}草稿`}
            </button>
            {steps.length > 0 && <span>{steps.filter((step) => step.done).length}/{steps.length} 项</span>}
          </footer>
        </>
      )}
    </section>
  );
}

export function TaskTiles(props: TileProps) {
  const { items, category, list } = props;
  const categories: Category[] = category ? [category] : ["孩子", "家务", "采购", "出游", "其他"];

  return (
    <div className={styles.tiles} data-single={list || !!category}>
      {categories.map((name) => {
        const group = items.filter((item) => item.category === name);

        if (!category && !group.length && (name === "其他" || (list && items.length))) {
          return null;
        }

        return <TaskTile {...props} key={name} category={name} items={group} />;
      })}
    </div>
  );
}
