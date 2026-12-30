import { categoryColors } from "@dayweave/ui";
import { shiftDay } from "@dayweave/contracts/days";
import { ArrowRight, ArrowUp, ChevronRight, Sparkles } from "lucide-react";
import { useState } from "react";
import type { SyncNote } from "../api/note";
import { FamilyNoteCard } from "./family-note-card";
import { Avatar } from "./avatar";
import { Month } from "./month";
import type { Item, Person } from "./types";
import styles from "./day-rail.module.css";

type RailProps = {
  calendar: React.RefObject<HTMLButtonElement | null>;
  note?: SyncNote;
  busy: boolean;
  items: Item[];
  today: string;
  date: string;
  demo: boolean;
  people: Person[];
  select: (iso: string) => void;
  assist: (text: string) => void;
  inspect: (item: Item) => void;
  coordinate: () => void;
};

function Brief({ items, today, select, demo, assist, coordinate }: RailProps) {
  const pending = items.filter((item) => item.date === today && !item.completed);
  const conflict = pending.find((item) => item.conflict);
  const tomorrow = shiftDay(today, 1) ?? today;
  const next = items.filter((item) => item.date === tomorrow && !item.completed).length;
  const done = items.filter((item) => item.date === today && item.completed).length;

  return (
    <section className="border-b border-[#eceef1] pb-5">
      <h2 className="flex h-[68px] items-center gap-2 text-[17px]">
        <Sparkles size={21} className="text-[#3970f5]" />今日简报
      </h2>
      <button className="text-[17px] font-semibold" onClick={conflict ? coordinate : () => select(today)}>
        {conflict ? `${conflict.time ?? ""} 的接送需要协调` : `今日待办 ${pending.length}`}
      </button>
      <div className="mt-2 flex min-h-11 flex-wrap items-center gap-3 text-sm text-slate-500">
        {conflict && <button onClick={coordinate}>时间冲突 {pending.filter((item) => item.conflict).length}</button>}
        <button onClick={() => select(today)}>{done} 项已完成</button>
        <button onClick={() => select(tomorrow)}>明日 {next} 项</button>
      </div>
      <div className={styles.actions}>
        {conflict ? (
          <button onClick={coordinate}>协调分工 <ArrowRight size={15} /></button>
        ) : (
          <button onClick={() => select(today)}>查看今天 <ArrowRight size={15} /></button>
        )}
        <button onClick={() => demo ? assist("周末去湖边野餐") : select(tomorrow)}>{demo ? "规划周末" : "查看明天"}</button>
      </div>
    </section>
  );
}

function Upcoming({ items, today, inspect, select }: RailProps) {
  const upcoming = items
    .filter((item) => !item.completed && item.date && item.date > today)
    .sort((a, b) => `${a.date}${a.time ?? ""}`.localeCompare(`${b.date}${b.time ?? ""}`))
    .slice(0, 3);
  const tomorrow = shiftDay(today, 1) ?? today;

  return (
    <section className="mt-[19px]">
      <button className="mb-1.5 h-[26px] w-full justify-between text-base font-semibold" onClick={() => select(upcoming[0]?.date ?? tomorrow)}>
        接下来 <ChevronRight size={17} className="text-slate-500" />
      </button>
      {upcoming.map((item) => (
        <button key={item.taskId} className={styles.event} onClick={() => inspect(item)}>
          <i className="h-[34px] w-[3px] rounded" style={{ background: categoryColors[item.category] }} />
          <span className="min-w-0 flex-1 truncate text-sm">
            {item.title}
            <small className="mt-[3px] block text-xs text-slate-500">
              {item.date === tomorrow ? "明天" : item.date}　{item.time || "全天"}
            </small>
          </span>
          {item.person && <Avatar person={item.person} size={24} />}
        </button>
      ))}
    </section>
  );
}

export function DayRail(props: RailProps) {
  const [text, setText] = useState("");

  return (
    <aside className={styles.rail}>
      <div className={styles.scroll}>
        <Brief {...props} />
        <Month key={props.date} {...props} />
        <FamilyNoteCard {...props} />
        <Upcoming {...props} />
      </div>
      <form className={styles.ask} onSubmit={(event) => {
        event.preventDefault();
        props.assist(text.trim());
      }}>
        <Sparkles className="text-blue-600" size={17} />
        <input aria-label="一句话生成待办" placeholder="用一句话记事…" maxLength={500} value={text}
          onChange={(event) => setText(event.target.value)} />
        <button aria-label="生成待办草稿" disabled={!text.trim()}><ArrowUp size={16} /></button>
      </form>
    </aside>
  );
}
