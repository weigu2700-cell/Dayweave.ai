import Link from "next/link";
import { routes } from "@/config/routes";
import { useText } from "@/lib/i18n/language";
import { categoryLabels } from "../shared/labels";
import { WeaveMark } from "@dayweave/ui/web/brand";
import { CategoryIcon } from "@dayweave/ui/web/category-icon";
import {
  CalendarClock, CalendarDays, CalendarRange, CircleCheck, Clock3,
  MessagesSquare, MonitorPlay, Search, Trash2,
  SquareCheck, UserRound, UsersRound, type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "../shared/avatar";
import type { Category, Person } from "../types";
import styles from "./navigation.module.css";

type NavigationProps = {
  people: Person[];
  demo: boolean;
  selected: string;
  choose: (filter: string) => void;
  counts: Record<string, number>;
  action: (key: string) => void;
  busy: boolean;
};

const spaces: Category[] = ["家务", "采购", "孩子", "出游", "其他"];

function Dock({ action, choose, demo, people, busy, selected }: NavigationProps) {
  const { t } = useText();

  function tool(label: "search" | "resetDemo", Icon: LucideIcon) {
    return (
      <button aria-label={t(label)} title={t(label)} aria-pressed={label === "search" ? selected === label : undefined} onClick={() => action(label)}>
        <Icon aria-hidden size={20} />
      </button>
    );
  }

  return (
    <nav data-dock aria-label={t("tools")} className={styles.dock}>
      <span aria-label="DayWeave" role="img"
        className="mb-[17px] grid min-h-[37px] w-[37px] place-items-center rounded-[9px] bg-white text-[#3970f5] shadow-[0_2px_6px_#21336111]">
        <WeaveMark />
      </span>
      <button aria-label={t("allTasks")} title={t("allTasks")} aria-pressed={selected === "all"} onClick={() => choose("all")}>
        <SquareCheck aria-hidden size={21} />
      </button>
      {tool("search", Search)}
      <div className="mt-auto flex flex-col gap-3.5">
        {demo && tool("resetDemo", MonitorPlay)}
      </div>
      {!demo && people[0] && (
        <button disabled={busy} aria-label={t("signOut")} title={t("signOut")} onClick={() => action("signOut")}>
          <Avatar person={people[0]} size={31} />
        </button>
      )}
    </nav>
  );
}

export function Navigation(props: NavigationProps) {
  const { t } = useText();
  const names = categoryLabels(t);
  const { choose, action, counts, selected, demo, people } = props;

  function entry(key: string, icon: ReactNode, label: ReactNode, count = counts[key]) {
    return (
      <button key={key} className={`${styles.entry} group`} aria-pressed={selected === key} onClick={() => choose(key)}>
        {icon}
        <span className="min-w-0 truncate">{label}</span>
        {!!count && (
          <span className={key === "review" || key === "overdue"
            ? "ml-auto min-w-[21px] rounded-[7px] bg-[#fff0e0] text-[12px] font-[570] text-[#aa551e]"
            : "ml-auto text-[12px] text-[#646e80] tabular-nums group-aria-pressed:text-inherit"}>
            {count}
          </span>
        )}
      </button>
    );
  }

  return (
    <>
      <Dock {...props} />
      <aside data-sidebar className={styles.sidebar}>
        <div className={`${styles.tabs} flex gap-0.5 rounded-[10px] bg-[#eff0f3] p-[3px]`}>
          {!demo && (
            <Link href={routes.personal} className="flex min-h-8 flex-1 items-center justify-center gap-1 text-sm text-slate-600 hover:text-blue-700">
              <UserRound aria-hidden size={16} />{t("personal")}
            </Link>
          )}
          {demo && <button aria-pressed={selected === people[0].id} onClick={() => action("personal")}><UserRound size={16} />{t("personal")}</button>}
          <span className="flex items-center gap-3 px-1 font-semibold"><UsersRound size={17} />{t("family")}</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <nav className={styles.group} aria-label={t("views")}>
            {entry("today", <CalendarRange size={18} />, t("today"))}
            {entry("overdue", <CalendarClock size={18} />, t("overdue"))}
            {entry("week", <CalendarDays size={18} />, t("week"))}
            {entry("review", <MessagesSquare size={18} color="#b77b41" />, t("review"))}
            {entry("unscheduled", <Clock3 size={18} />, t("unscheduled"))}
          </nav>
          <section className={styles.group}>
            <header>{t("relatives")}</header>
            {people.map((person, index) => entry(
              person.id, <Avatar person={person} size={24} />,
              <>{person.name}{index === 0 && <small className="ml-2 text-slate-500">{t("me")}</small>}</>,
              counts[person.id],
            ))}
          </section>
          <section className={styles.group}>
            <header>{t("categories")}</header>
            {spaces.map((key) => entry(
              key, <CategoryIcon category={key} />, names[key],
            ))}
          </section>
        </div>
        <footer className="mt-[7px] flex flex-col border-t border-[#e9eaee] pt-[9px]">
          {entry("done", <CircleCheck size={18} />, t("done"), 0)}
          {!demo && (
            <button className={styles.entry} onClick={() => action("trash")}>
              <Trash2 size={18} />{t("trash")}
            </button>
          )}
        </footer>
      </aside>
    </>
  );
}
