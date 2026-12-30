import { ChevronDown, Ellipsis, PanelLeft, Plus } from "lucide-react";
import { Avatar } from "./avatar";
import type { Person } from "./types";
import styles from "./desk.module.css";

type HeaderProps = {
  title: string;
  people: Person[];
  toggle: () => void;
  action: (key: string) => void;
};

export function DeskHeader({ title, people, toggle, action }: HeaderProps) {
  return (
    <header className={styles.top}>
      <button aria-label="切换侧栏" title="切换侧栏" onClick={toggle}><PanelLeft size={17} /></button>
      <div className="flex min-w-0 items-center gap-2 border-l border-slate-100 pl-4">
        <span className={styles.picture} />
        <h1 className="truncate" title={title}>{title}</h1>
        <button aria-label="切换家庭" title="切换家庭" onClick={() => action("设置")}><ChevronDown size={15} /></button>
      </div>
      <button className="ml-auto -space-x-1.5" aria-label="查看家人" onClick={() => action("家庭成员")}>
        {people.slice(0, 5).map((p) => <Avatar key={p.id} person={p} size={28} />)}
      </button>
      <button aria-label="管理家庭" title="管理家庭" onClick={() => action("设置")}><Plus size={24} className="rounded-full bg-blue-50 p-1 text-blue-600" /></button>
      <button aria-label="更多" onClick={() => action("设置")}><Ellipsis size={18} /></button>
    </header>
  );
}
