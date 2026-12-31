import type { TaskOverlapIndex } from "@dayweave/contracts/task-overlap";
import { useText } from "@/lib/i18n/language";
import { Collapsible } from "@base-ui/react/collapsible";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { categoryLabels, shortCategoryLabels } from "../shared/labels";
import { CategoryIcon } from "@dayweave/ui/web/category-icon";
import { CalendarCheck, ChevronDown, Plus } from "lucide-react";
import { useState } from "react";
import { TaskRow } from "./task-row";
import type { Category, Item } from "../types";
import styles from "./task-tiles.module.css";
import motion from "../shared/motion.module.css";

const themes = {
  孩子: styles.child, 家务: styles.home, 采购: styles.shop, 出游: styles.trip, 其他: styles.other,
};

type TileProps = {
  overlaps: TaskOverlapIndex;
  items: Item[];
  busy: boolean;
  list: boolean;
  overdueOn?: string;
  category?: Category;
  add: (category: Category) => void;
  change: (task: Item, done: boolean) => void;
  inspect: (task: Item) => void;
  step: (task: Item, stepId: string, done: boolean) => void;
};

function TaskTile({ category, items, add, ...actions }: TileProps & { category: Category }) {
  const { t } = useText();
  const names = categoryLabels(t);
  const [collapsed, setCollapsed] = useState(false);
  const [rows] = useAutoAnimate<HTMLUListElement>({ duration: 210, animations: { remove: false } });
  const remaining = items.filter((item) => !item.completed).length;
  const label = t(collapsed ? "expand" : "collapse", { category: names[category] });

  return (
    <Collapsible.Root render={<section />} open={!collapsed} onOpenChange={(open) => setCollapsed(!open)}
      aria-label={names[category]} className={`${styles.tile} ${themes[category]} ${collapsed ? "self-start" : ""}`}>
      <header className="flex min-h-[35px] items-center gap-[3px]">
        <CategoryIcon category={category} size={22} />
        <h2 className="mx-1.5 text-base text-[#282f3c]">{names[category]}</h2>
        <span className="mr-auto rounded-md bg-white/65 px-1.5 text-xs leading-5 font-medium tabular-nums">{remaining}</span>
        {!actions.overdueOn && (
          <button aria-label={t("addIn", { category: shortCategoryLabels(t)[category] })} onClick={() => add(category)}>
            <Plus aria-hidden size={17} strokeWidth={1.5} />
          </button>
        )}
        <Collapsible.Trigger aria-label={label} title={label}>
          <ChevronDown aria-hidden size={16} />
        </Collapsible.Trigger>
      </header>
      <Collapsible.Panel className={motion.reveal} inert={collapsed}>
        <ul ref={rows} className="pt-1.5">
          {items.map((item) => <TaskRow key={item.taskId} item={item} {...actions} />)}
          {!items.length && <li className="grid min-h-12 place-items-center text-[13px]">{t("empty")}</li>}
        </ul>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

export function TaskTiles(props: TileProps) {
  const { t } = useText();
  const { items, category, list, overdueOn } = props;

  if (overdueOn && !items.length) {
    return (
      <div role="status" className={`${motion.preview} flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-10 text-sm text-slate-600`}>
        <CalendarCheck size={19} aria-hidden className="text-emerald-700" />
        {t("emptyOverdue")}
      </div>
    );
  }

  const categories: Category[] = category ? [category] : ["孩子", "家务", "采购", "出游", "其他"];

  const oneGroup = overdueOn && items.every((item) => item.category === items[0].category);
  return (
    <div className={`${styles.tiles} ${motion.tiles}`} data-single={list || !!category || !!oneGroup}>
      {categories.map((name) => {
        const group = items.filter((item) => item.category === name);

        if (!category && !group.length && (overdueOn || name === "其他" || (list && items.length))) {
          return null;
        }

        return <TaskTile {...props} key={name} category={name} items={group} />;
      })}
    </div>
  );
}
