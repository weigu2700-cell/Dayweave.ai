import { categoryNames as names } from "@dayweave/ui";
import { CategoryIcon } from "@dayweave/ui/web/category-icon";
import {
  CalendarDays, CalendarRange, CircleCheck, Clock3,
  MessagesSquare, MonitorPlay, Search,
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
  function tool(label: string, Icon: LucideIcon) {
    return (
      <button aria-label={label} title={label} aria-pressed={label === "搜索" ? selected === label : undefined} onClick={() => action(label)}>
        <Icon aria-hidden size={20} />
      </button>
    );
  }

  return (
    <nav data-dock aria-label="常用工具" className={styles.dock}>
      <span aria-label="DayWeave" role="img"
        className="mb-[17px] grid min-h-[37px] w-[37px] place-items-center rounded-[9px] bg-white text-[#3970f5] shadow-[0_2px_6px_#21336111]">
        <svg aria-hidden width="26" height="26" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="3.3">
          {[0, 90, 180, 270].map((angle) => (
            <path key={angle} d="M17 17C-4 18 2 2 10 3c7 1 8 10 8 15" transform={`rotate(${angle} 18 18)`} />
          ))}
        </svg>
      </span>
      <button aria-label="全部安排" title="全部安排" aria-pressed={selected === "全部"} onClick={() => choose("全部")}>
        <SquareCheck aria-hidden size={21} />
      </button>
      {tool("搜索", Search)}
      <div className="mt-auto flex flex-col gap-3.5">
        {demo && tool("演示", MonitorPlay)}
      </div>
      {!demo && people[0] && (
        <button disabled={busy} aria-label="退出登录" title="退出登录" onClick={() => action("退出登录")}>
          <Avatar person={people[0]} size={31} />
        </button>
      )}
    </nav>
  );
}

export function Navigation(props: NavigationProps) {
  const { choose, action, counts, selected, demo, people } = props;

  function entry(key: string, icon: ReactNode, label: ReactNode = key, count = counts[key]) {
    return (
      <button key={key} className={`${styles.entry} group`} aria-pressed={selected === key} onClick={() => choose(key)}>
        {icon}
        <span className="min-w-0 truncate">{label}</span>
        {!!count && (
          <span className={key === "待协调"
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
          {demo && <button aria-pressed={selected === people[0].id} onClick={() => action("个人")}><UserRound size={16} />个人</button>}
          <span className="flex items-center gap-3 px-1 font-semibold"><UsersRound size={17} />家庭</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <nav className={styles.group} aria-label="安排视图">
            {entry("今天", <CalendarRange size={18} />)}
            {entry("近 7 天", <CalendarDays size={18} />)}
            {demo && entry("待协调", <MessagesSquare size={18} color="#b77b41" />)}
            {entry("稍后安排", <Clock3 size={18} />)}
          </nav>
          <section className={styles.group}>
            <header>家人</header>
            {people.map((person, index) => entry(
              person.id, <Avatar person={person} size={24} />,
              <>{person.name}{index === 0 && <small className="ml-2 text-slate-500">我</small>}</>,
              counts[person.id],
            ))}
          </section>
          <section className={styles.group}>
            <header>生活空间</header>
            {spaces.map((key) => entry(
              key, <CategoryIcon category={key} />, names[key],
            ))}
          </section>
        </div>
        <footer className="mt-[7px] flex flex-col border-t border-[#e9eaee] pt-[9px]">
          {entry("已完成", <CircleCheck size={18} />, "已完成", 0)}
        </footer>
      </aside>
    </>
  );
}
