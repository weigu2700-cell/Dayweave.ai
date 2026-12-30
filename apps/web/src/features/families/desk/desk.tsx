import { categoryNames as names } from "@dayweave/ui";
import { Dialog } from "@base-ui/react/dialog";
import type { CreateTask } from "@dayweave/contracts";
import { memberIdSchema, type MemberId } from "@dayweave/contracts/identifiers";
import { ChevronDown, Layers, LayoutGrid, List, Plus, Sparkles } from "lucide-react";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import type { SyncNote } from "../api/note";
import { DeskHeader } from "./desk-header";
import { Composer, type Seed } from "./composer";
import { DayRail } from "./day-rail";
import { Navigation } from "./navigation";
import { ScheduleEditor, type ScheduleTask } from "./task-schedule";
import { TaskTiles } from "./task-tiles";
import type { Category, Item, Person } from "./types";
import { deskView } from "./view";
import styles from "./desk.module.css";

type Props = Omit<ComponentProps<typeof Composer>, "seed" | "assignees"> & {
  note?: SyncNote;
  title: string;
  items: Item[];
  people: Person[];
  today: string;
  schedule?: ScheduleTask;
  change: (item: Item, completed: boolean) => void;
  assign?: (item: Item, assigneeId: MemberId | null) => void;
  step: (item: Item, index: number, done: boolean) => void;
  updateDemo?: (item: Item) => void;
  controls?: ReactNode;
  logout?: () => void;
};

export function Desk({ note, title, items, today, people, busy, generate, save, change, step, assign, schedule, updateDemo, controls, logout }: Props) {
  const demo = !!updateDemo;
  const [view, setView] = useState({ selected: "今天", query: "" });
  const { selected, query } = view;
  const [list, setList] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [seed, setSeed] = useState<Seed>();
  const [detail, setDetail] = useState<Item>();
  const [panel, setPanel] = useState("");
  const calendar = useRef<HTMLButtonElement>(null);
  const { counts, visible, done, category } = deskView(items, today, selected, query);
  const date = /^\d{4}-/.test(selected) ? selected : today;
  const day = new Date(date + "T12:00:00");
  const person = people.find((p) => p.id === selected);
  const heading = category ? names[category] : person?.name ?? (date !== today ? "日程" : selected);

  function choose(key: string) {
    if (window.matchMedia("(width < 1040px)").matches) {
      setHidden(false);
    }

    setView({ selected: key === today ? "今天" : key, query: "" });
    setPanel("");
  }

  function add(group: Category = category ?? "其他", text = "") {
    setSeed({ text, category: group, date: selected === "稍后安排" ? null : date, generate: !!text });
  }

  function inspect(item: Item) {
    // 保存结束前重开详情会读到旧安排。
    if (busy) {
      return;
    }

    setDetail(item);
    setPanel("记事详情");
  }

  function action(key: string) {
    switch (key) {
      case "退出登录": return logout?.();
      case "日历": return calendar.current?.click();
      case "新建": return add();
      case "智能添加": return setSeed({ text: "", category: category ?? "其他", date, generate: true });
      case "个人": return choose(people[0].id);
      case "搜索": return choose("搜索");
      case "演示": return location.reload();
      default: setPanel(key);
    }
  }

  async function confirm(draft: CreateTask) {
    const saved = await save(draft);

    if (saved) {
      const target = draft.date === today ? "今天" : draft.date ?? "稍后安排";
      // 保存期间若已切换视图，保留用户的新选择。
      setView((current) => current === view ? { selected: target, query: "" } : current);
    }

    return saved;
  }

  const progress = visible.length ? done / visible.length : 0;

  return (
    <div className={styles.desk} data-desk data-hidden={hidden}>
      <Navigation busy={busy} people={people} demo={demo} selected={selected} choose={choose} counts={counts} action={action} />
      <div className={styles.center}>
        <DeskHeader title={title} people={people} toggle={() => setHidden(!hidden)} action={action} />
        <p className="hidden p-6 max-sm:block">请使用 DayWeave App 或在电脑上打开家庭桌面。</p>
        <div className={styles.page}>
          <div className="mb-[17px] flex items-baseline gap-4">
            <h2 className="truncate font-display text-[33px] leading-[41px] font-bold">{heading}</h2>
            <span className="shrink-0 text-sm text-slate-500">{day.getMonth()+1}月{day.getDate()}日　周{"日一二三四五六"[day.getDay()]}</span>
            <span className="ml-auto flex shrink-0 items-center gap-2 self-center text-[13px] text-slate-500">
              <i className="size-4 rounded-full p-[3px]" style={{ background: `conic-gradient(#3970f5 ${progress}turn,#e6eaf0 0)` }}>
                <i className="block size-full rounded-full bg-white" />
              </i>
              {done} / {visible.length} 已完成
            </span>
          </div>
          {selected === "搜索" && <input autoFocus aria-label="搜索安排" className="mb-3" value={query} onChange={(e) => setView({ selected, query: e.target.value })} />}
          <Composer assignees={assign && people} seed={seed} busy={busy} generate={generate} save={confirm} />
          <div className={styles.tools}>
            <button onClick={() => setPanel("生活空间")}><Layers size={15} />按空间<ChevronDown size={13} /></button>
            <button className="ml-auto text-blue-600" onClick={() => action("智能添加")}><Sparkles size={14} />智能添加</button>
            <button aria-label="添加安排" onClick={() => add()}><Plus size={17} /></button>
            <div className="flex rounded-lg bg-[#f0f1f4] p-0.5">
              <button aria-label="桌面" aria-pressed={!list} onClick={() => setList(false)}><LayoutGrid size={16} /></button>
              <button aria-label="列表" aria-pressed={list} onClick={() => setList(true)}><List size={16} /></button>
            </div>
          </div>
          <TaskTiles items={visible} busy={busy} demo={demo} category={category} list={list} add={add} change={change}
            inspect={inspect} assist={(c) => setSeed({ category: c, date, text: "", generate: true })}
            step={step} />
        </div>
      </div>
      <DayRail busy={busy} note={note} calendar={calendar} people={people} items={items} today={today} date={date} demo={demo} select={choose}
        assist={(text) => add("其他", text)} inspect={inspect} coordinate={() => choose("待协调")} />
      <Dialog.Root open={!!panel} onOpenChange={(open) => !open && setPanel("")}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-20 bg-slate-900/20" />
          <Dialog.Popup className="panel fixed top-1/2 left-1/2 z-30 grid max-h-[85vh] w-[min(92vw,420px)] -translate-1/2 gap-4 overflow-auto">
            <Dialog.Title>{panel}</Dialog.Title>
            {panel === "生活空间" ? Object.entries(names).map(([key, name]) =>
              <Dialog.Close key={key} onClick={() => choose(key)}>{name}</Dialog.Close>
            ) : panel === "记事详情" && detail ? (
              <>
                <button onClick={() => choose(detail.date ?? "稍后安排")}>{detail.title} · {detail.date ?? "稍后安排"}</button>
                {schedule && (
                  <ScheduleEditor key={detail.taskId} item={detail} busy={busy} save={schedule} close={() => setPanel("")} />
                )}
                {assign && (
                  <fieldset disabled={busy} className="grid gap-2">
                    <legend className="mb-2 text-sm text-muted">负责人</legend>
                    {people.map((p) => (
                      <Dialog.Close key={p.id} disabled={p.id === detail.assigneeId}
                        onClick={() => assign(detail, memberIdSchema.parse(p.id))}>
                        {p.id === detail.assigneeId ? `${p.name}（当前）` : `交给${p.name}`}
                      </Dialog.Close>
                    ))}
                    {detail.assigneeId && <Dialog.Close onClick={() => assign(detail, null)}>取消分配</Dialog.Close>}
                  </fieldset>
                )}
                {updateDemo && people.map((p) => (
                  <Dialog.Close key={p.id} onClick={() => updateDemo({ ...detail, person: p, conflict: undefined })}>
                    交给{p.name}
                  </Dialog.Close>
                ))}
              </>
            ) : controls ?? people.map((p) => (
              <button key={p.id} onClick={() => choose(p.id)}>{p.name}</button>
            ))}
            <Dialog.Close>关闭</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
