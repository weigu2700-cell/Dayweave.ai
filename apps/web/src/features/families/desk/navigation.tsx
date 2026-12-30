import { categoryNames as names } from "@dayweave/ui";
import {
  CalendarDays, CalendarRange, CircleCheck, Clock3, GraduationCap, House, ListChecks,
  MessagesSquare, MonitorPlay, Mountain, Plus, Search, Settings, Shapes, ShoppingBag,
  Sparkles, SquareCheck, UserRound, UsersRound, type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "./avatar";
import type { Category, Person } from "./types";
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

const spaces: [Category, LucideIcon, string][] = [
  ["家务", House, "#359d81"],
  ["采购", ShoppingBag, "#d88733"],
  ["孩子", GraduationCap, "#8a64d3"],
  ["出游", Mountain, "#528bd8"],
  ["其他", Shapes, "#757c90"],
];

function Dock({ action, choose, demo, people, busy }: NavigationProps) {
  function tool(label: string, Icon: LucideIcon) {
    return (
      <button aria-label={label} title={label} onClick={() => action(label)}>
        <Icon aria-hidden size={20} />
      </button>
    );
  }

  const account = demo ? "设置" : "退出登录";

  return (
    <nav data-dock aria-label="常用工具" className={styles.dock}>
      <button aria-label="DayWeave 首页" className={styles.logo} onClick={() => choose("今天")}>
        <svg aria-hidden width="26" height="26" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="3.3">
          {[0, 90, 180, 270].map((angle) => (
            <path key={angle} d="M17 17C-4 18 2 2 10 3c7 1 8 10 8 15" transform={`rotate(${angle} 18 18)`} />
          ))}
        </svg>
      </button>
      <button aria-label="全部安排" className={styles.active} onClick={() => choose("全部")}>
        <SquareCheck aria-hidden size={21} />
      </button>
      {tool("日历", CalendarDays)}
      {tool("家庭成员", UsersRound)}
      {tool("搜索", Search)}
      <button aria-label="智能添加" title="智能添加" className={styles.spark} onClick={() => action("智能添加")}>
        <Sparkles aria-hidden size={20} fill="currentColor" />
      </button>
      {demo && tool("演示", MonitorPlay)}
      {tool("设置", Settings)}
      {people[0] && (
        <button disabled={busy} aria-label={account} title={account} onClick={() => action(account)}>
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
      <button key={key} className={styles.entry} aria-pressed={selected === key} onClick={() => choose(key)}>
        {icon}
        <span className="min-w-0 truncate">{label}</span>
        {!!count && <span className={key === "待协调" ? styles.badge : styles.count}>{count}</span>}
      </button>
    );
  }

  return (
    <>
      <Dock {...props} />
      <aside data-sidebar className={styles.sidebar}>
        <div className={styles.tabs}>
          {demo && <button aria-pressed={selected === people[0].id} onClick={() => action("个人")}><UserRound size={16} />个人</button>}
          <button aria-pressed={!demo || selected !== people[0].id} onClick={() => choose("今天")}><UsersRound size={16} />家庭</button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <nav className={styles.group} aria-label="安排视图">
            {entry("今天", <CalendarRange size={18} />)}
            {entry("近 7 天", <CalendarDays size={18} />)}
            {demo ? entry("待协调", <MessagesSquare size={18} color="#b77b41" />) : entry("全部", <ListChecks size={18} />)}
            {entry("稍后安排", <Clock3 size={18} />)}
          </nav>
          <section className={styles.group}>
            <header>家人<button aria-label="管理家人" onClick={() => action("家庭成员")}><Plus size={17} /></button></header>
            {people.map((person, index) => entry(
              person.id, <Avatar person={person} size={24} />,
              <>{person.name}{index === 0 && <small className="ml-2 text-[#858994]">我</small>}</>,
              counts[person.id],
            ))}
          </section>
          <section className={styles.group}>
            <header>生活空间<button aria-label="新建记事" onClick={() => action("新建")}><Plus size={17} /></button></header>
            {spaces.map(([key, Icon, color]) => (key !== "其他" || counts[key] || selected === key) && entry(
              key, <i className={styles.kind} style={{ color }}><Icon size={17} /></i>, names[key],
            ))}
          </section>
        </div>
        <footer className={styles.group}>
          {entry("已完成", <CircleCheck size={18} />, "已完成", 0)}
          <button className={styles.entry} onClick={() => action("设置")}><Settings size={18} />家庭设置</button>
        </footer>
      </aside>
    </>
  );
}
