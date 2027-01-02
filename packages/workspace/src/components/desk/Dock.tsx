import { WeaveMark } from "@dayweave/ui/web/brand";
import { AccountButtons } from "../AccountPanel";
import { LogOut, CalendarDays, House, MonitorPlay, Search, SquareCheck } from "lucide-react";
import type { ReactNode } from "react";
import { useText } from "@/lib/i18n";
import styles from "./navigation.module.css";

type Props = {
  active: string;
  notifications?: ReactNode;
  familyView?: (key: "today" | "calendar") => void;
  all: () => void;
  search: () => void;
  logout: () => void;
  busy: boolean;
  reset?: () => void;
  locked?: boolean;
};

export function Dock({ notifications, active, familyView, all, search, logout, busy, reset, locked }: Props) {
  const { t } = useText();

  return (
    <nav data-dock aria-label={t("tools")} className={styles.dock}>
      <span aria-label="DayWeave" role="img"
        className="mb-[17px] grid min-h-[37px] w-[37px] place-items-center rounded-[9px] bg-white text-[#3970f5] shadow-[0_2px_6px_#21336111]">
        <WeaveMark />
      </span>
      {familyView && (
        <>
          <button aria-label={t("deskHome")} title={t("deskHome")} aria-pressed={active === "today"} onClick={() => familyView("today")}>
            <House aria-hidden size={21} />
          </button>
          <button aria-label={t("calendar")} title={t("calendar")} aria-pressed={active === "calendar"} onClick={() => familyView("calendar")}>
            <CalendarDays aria-hidden size={21} />
          </button>
        </>
      )}
      <button aria-label={t("allTasks")} title={t("allTasks")} aria-pressed={active === "all"} disabled={locked} onClick={all}>
        <SquareCheck aria-hidden size={21} />
      </button>
      {notifications}
      <button aria-label={t("search")} title={t("search")} aria-pressed={active === "search"} disabled={locked} onClick={search}>
        <Search aria-hidden size={20} />
      </button>
      <div className="mt-auto flex flex-col gap-3.5">
        {reset && <button aria-label={t("resetDemo")} title={t("resetDemo")} onClick={reset}><MonitorPlay aria-hidden size={20} /></button>}
        <AccountButtons />
      </div>
      {!reset && <button disabled={busy} aria-label={t("signOut")} title={t("signOut")} onClick={logout}><LogOut size={17} /></button>}
    </nav>
  );
}

export function SpaceTabs({ children }: { children: ReactNode }) {
  return <div className={`${styles.tabs} flex gap-0.5 rounded-[10px] bg-[#eff0f3] p-[3px]`}>{children}</div>;
}
