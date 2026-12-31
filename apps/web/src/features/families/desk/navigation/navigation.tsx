import { ViewEntry } from "@/components/desk/view-entry";
import Link from "next/link";
import { routes } from "@/config/routes";
import { useText } from "@/lib/i18n/language";
import { categoryLabels } from "../shared/labels";
import { Dock, SpaceTabs } from "@/components/desk/dock";
import { CategoryIcon } from "@dayweave/ui/web/category-icon";
import {
  CalendarClock, CalendarDays, CalendarRange, CircleCheck, Clock3,
  MessagesSquare, Trash2, UserRound, UsersRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "../shared/avatar";
import type { Category, Person } from "../types";
import styles from "@/components/desk/navigation.module.css";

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

export function Navigation(props: NavigationProps) {
  const { t } = useText();
  const names = categoryLabels(t);
  const { choose, action, counts, selected, demo, people } = props;

  function entry(key: string, icon: ReactNode, label: ReactNode, count = counts[key]) {
    return <ViewEntry key={key} icon={icon} label={label} count={count} active={selected === key}
      urgent={key === "review" || key === "overdue"} choose={() => choose(key)} />;
  }

  return (
    <>
      <Dock active={selected} all={() => choose("all")} search={() => action("search")} busy={props.busy}
        logout={() => action("signOut")} reset={demo ? () => action("resetDemo") : undefined}
        avatar={!demo && people[0] && <Avatar person={people[0]} size={31} />} />
      <aside data-sidebar className={styles.sidebar}>
        <SpaceTabs>
          {!demo && (
            <Link href={routes.personal} className="flex min-h-8 flex-1 items-center justify-center gap-1 text-sm text-slate-600 hover:text-blue-700">
              <UserRound aria-hidden size={16} />{t("personal")}
            </Link>
          )}
          {demo && <button aria-pressed={selected === people[0].id} onClick={() => action("personal")}><UserRound size={16} />{t("personal")}</button>}
          <span className="flex items-center gap-3 px-1 font-semibold"><UsersRound size={17} />{t("family")}</span>
        </SpaceTabs>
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
