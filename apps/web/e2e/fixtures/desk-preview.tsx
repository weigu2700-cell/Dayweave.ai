"use client";

import { useState } from "react";
import { Desk } from "@/features/families/desk/desk";
import type { Item, Person } from "@/features/families/desk/types";
import album from "./album.webp";

const today = "2026-12-30";
const people: Person[] = ["小林", "陈晨", "外婆", "阿满"].map((name, i) => ({
  name, id: name, portrait: i,
}));
const steps = (...titles: string[]) => titles.map((title, i) => ({ title, done: i === 0 }));
const rows: (Pick<Item, "title" | "category"> & Partial<Item>)[] = [
  { title: "阿满的手工课", category: "孩子", time: "15:30", person: people[3] },
  { title: "接阿满放学", category: "孩子", time: "16:30", person: people[0], conflict: "小林此时有其他安排" },
  { title: "送阿满去幼儿园", category: "孩子", time: "07:40", person: people[1], completed: true },
  { title: "收阳台上的衣服", category: "家务", time: "11:00", person: people[2] },
  { title: "取门口的快递", category: "家务", time: "17:30" },
  { title: "一起收拾餐桌", category: "家务", time: "19:00", person: people[3] },
  { title: "去超市买晚餐食材", category: "采购", time: "15:30", person: people[1],
    steps: steps("番茄 4 个", "牛肉 500 克", "鸡蛋一盒", "鲜牛奶") },
  { title: "准备周末野餐清单", category: "出游", time: "20:30", person: people[0],
    steps: steps("野餐垫", "三明治", "风筝") },
  { title: "带阿满去上绘画课", category: "孩子", date: "2026-12-31", time: "08:30", person: people[1] },
  { title: "阿满的绘画课", category: "孩子", date: "2026-12-31", time: "09:00", person: people[3] },
  { title: "买水果", category: "采购", date: "2027-01-01", person: people[2] },
  { title: "去湖边野餐", category: "出游", date: "2027-01-02", person: people[0] },
  { title: "整理储物间", category: "家务", date: null, person: people[0] },
  { title: "借绘本", category: "孩子", date: null, person: people[3] },
];
const initial: Item[] = rows.map((row, i) =>
  ({ taskId: String(i), version: 1, completed: false, date: today, ...row }));

export function Preview() {
  const [items, setItems] = useState(initial);
  const update = (next: Item) => setItems((old) => old.map((item) => item.taskId === next.taskId ? next : item));

  return (
    <div style={{ "--portraits": `url(${album.src})` } as React.CSSProperties}>
      <Desk title="晴川小屋" items={items} people={people} today={today} busy={false}
        updateDemo={update} change={(item, completed) => update({ ...item, completed })}
        step={(item, index, done) => update({
          ...item, steps: item.steps?.map((s, i) => i === index ? { ...s, done } : s),
        })}
        generate={async (text) => ({
          title: text.replace(/^明天/, ""), date: text.startsWith("明天") ? "2026-12-31" : today,
          category: /买|超市/.test(text) ? "采购" : /放学/.test(text) ? "孩子" : /野餐/.test(text) ? "出游" : "家务",
        })}
        save={async (draft) => {
          const steps = draft.steps?.map((title) => ({ title, done: false }));
          setItems((old) => [{ ...draft, steps, version: 1, completed: false, taskId: crypto.randomUUID() }, ...old]);
          return true;
        }}
      />
    </div>
  );
}
