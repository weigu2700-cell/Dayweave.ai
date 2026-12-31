import { CalendarClock, CalendarDays, CalendarRange, CircleCheck, Clock3, ListTodo, Target, Trash2, UserRound } from "lucide-react";
import { useText } from "@/lib/i18n/language";
import { Dock, SpaceTabs } from "@/components/desk/dock";
import { Avatar } from "@dayweave/ui/web/avatar";
import { ViewEntry } from "@/components/desk/view-entry";
import styles from "@/components/desk/navigation.module.css";
import { filters, type Filter, type Selection, type planViews } from "../utils/planViews";

type Props = {
  familyEntry: React.ReactNode;
  views: ReturnType<typeof planViews>["views"];
  selection: Selection;
  choose: (filter: Filter) => void;
  logout: () => void;
  exiting: boolean;
  locked: boolean;
  trash: () => void;
  targets: boolean;
  openGoals: (() => void) | undefined;
  searching: boolean;
  search: () => void;
};

const icons = { allOpen: ListTodo, today: CalendarRange, overdue: CalendarClock, planWeek: CalendarDays, unscheduled: Clock3, done: CircleCheck };

export function PlanNavigation({ familyEntry, views, selection, choose, logout, exiting, locked, trash, targets, openGoals, searching, search }: Props) {
  const { t } = useText();

  return (
    <>
      <Dock active={searching ? "search" : !targets && selection.filter === "allOpen" ? "all" : ""}
        all={() => choose("allOpen")} search={search} locked={locked && !targets} logout={logout} busy={exiting}
        avatar={<Avatar name={t("me")} size={31} decorative />} />
      <aside data-sidebar className={styles.sidebar}>
        <SpaceTabs>
          <span className="flex items-center gap-3 px-1 font-semibold"><UserRound size={17} />{t("personal")}</span>
          {familyEntry}
        </SpaceTabs>
        <nav className={styles.group} aria-label={t("planViews")}>
          {filters.map((filter) => {
            const Icon = icons[filter];
            return <ViewEntry key={filter} disabled={locked && !targets} icon={<Icon size={18} />} label={t(filter)} count={views[filter].length}
              urgent={filter === "overdue"} active={!targets && selection.filter === filter} choose={() => choose(filter)} />;
          })}
          <hr className="my-2 border-line" />
          <ViewEntry icon={<Target size={18} />} label={t("goals")} active={targets} disabled={!openGoals} choose={() => openGoals?.()} />
        </nav>
        <footer className="mt-auto border-t border-line py-3">
          <button className={`${styles.entry} w-full`} disabled={locked} onClick={trash}>
            <Trash2 size={18} />{t("trash")}
          </button>
        </footer>
      </aside>
    </>
  );
}
