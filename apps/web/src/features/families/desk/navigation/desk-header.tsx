import { LanguagePicker, useText } from "@/lib/i18n/language";
import { ChevronDown, PanelLeft } from "lucide-react";
import { Avatar } from "../shared/avatar";
import type { Person } from "../types";

type HeaderProps = {
  demo: boolean;
  title: string;
  people: Person[];
  toggle: () => void;
  action: (key: string) => void;
};

export function DeskHeader({ demo, title, people, toggle, action }: HeaderProps) {
  const { t } = useText();
  return (
    <header className="flex h-[68px] shrink-0 items-center gap-3.5 border-b border-[#eceef1] px-(--pad) max-sm:px-2.5">
      <button className="min-h-8 min-w-8 text-[#606b7e] max-sm:hidden" aria-label={t("toggleSide")} title={t("toggleSide")} onClick={toggle}>
        <PanelLeft size={17} />
      </button>
      <div className="flex min-w-0 items-center gap-2 border-l border-slate-100 pl-4 max-sm:border-0 max-sm:pl-0">
        <span className="size-[26px] max-[350px]:hidden rounded-[7px] bg-[url(/desk/cover.webp)] bg-size-[335%_auto] bg-position-[85%_61%]" />
        <h1 className="min-w-0 text-[16px] font-semibold tracking-normal" aria-label={title} title={title}>
          <button className="min-h-8 min-w-8 max-w-full gap-2" aria-label={t("switchFamily")} title={t("manageHint")} onClick={() => action("settings")}>
            <span className="truncate">{title}</span><ChevronDown className="shrink-0" size={15} />
          </button>
        </h1>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2 @max-[530px]/center:flex-col @max-[530px]/center:gap-0">
        {demo && <span className="text-xs text-slate-500">{t("demo")}</span>}
        <LanguagePicker />
      </div>
      <div className="hidden -space-x-1.5 @min-[530px]/center:flex">
        {people.slice(0, 5).map((p) => <Avatar key={p.id} person={p} size={28} />)}
      </div>
    </header>
  );
}
