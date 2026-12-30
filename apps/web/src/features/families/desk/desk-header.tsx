import { ChevronDown, PanelLeft } from "lucide-react";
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
        <h1 className="min-w-0" aria-label={title} title={title}>
          <button className="max-w-full gap-2" aria-label="切换家庭" title="切换家庭与管理成员" onClick={() => action("设置")}>
            <span className="truncate">{title}</span><ChevronDown className="shrink-0" size={15} />
          </button>
        </h1>
      </div>
      <div className="ml-auto flex -space-x-1.5">
        {people.slice(0, 5).map((p) => <Avatar key={p.id} person={p} size={28} />)}
      </div>
    </header>
  );
}
