import { ChevronDown, PanelLeft } from "lucide-react";
import { Avatar } from "../shared/avatar";
import type { Person } from "../types";

type HeaderProps = {
  title: string;
  people: Person[];
  toggle: () => void;
  action: (key: string) => void;
};

export function DeskHeader({ title, people, toggle, action }: HeaderProps) {
  return (
    <header className="flex h-[68px] shrink-0 items-center gap-3.5 border-b border-[#eceef1] px-(--pad) max-sm:px-2.5">
      <button className="min-h-8 min-w-8 text-[#606b7e] max-sm:hidden" aria-label="切换侧栏" title="切换侧栏" onClick={toggle}>
        <PanelLeft size={17} />
      </button>
      <div className="flex min-w-0 items-center gap-2 border-l border-slate-100 pl-4">
        <span className="size-[26px] rounded-[7px] bg-[url(/desk/cover.webp)] bg-size-[335%_auto] bg-position-[85%_61%]" />
        <h1 className="min-w-0 text-[16px] font-semibold tracking-normal" aria-label={title} title={title}>
          <button className="min-h-8 min-w-8 max-w-full gap-2" aria-label="切换家庭" title="切换家庭与管理成员" onClick={() => action("设置")}>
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
