import { Menu } from "@base-ui/react/menu";
import { taskDraftSchema } from "@dayweave/contracts";
import { categoryNames } from "@dayweave/ui";
import { CategoryIcon } from "@dayweave/ui/web/category-icon";
import { Check, ChevronDown, Layers } from "lucide-react";
import type { Category } from "../types";
import motion from "../shared/motion.module.css";

export function SpaceMenu({ category, choose }: { category?: Category; choose: (key: Category) => void }) {
  return (
    <Menu.Root>
      <Menu.Trigger data-spaces><Layers size={15} />按空间<ChevronDown size={13} /></Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="start" sideOffset={6} className="z-20">
          <Menu.Popup aria-label="生活空间"
            className={`${motion.popup} max-h-[var(--available-height)] w-44 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 text-sm shadow-lg`}>
            {taskDraftSchema.shape.category.options.map((key) => (
              <Menu.Item key={key} aria-current={category === key || undefined} onClick={() => choose(key)}
                className="flex h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-slate-700 data-highlighted:bg-blue-50">
                <CategoryIcon category={key} size={18} />
                {categoryNames[key]}
                {category === key && <Check className="ml-auto text-blue-600" size={15} aria-hidden />}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
