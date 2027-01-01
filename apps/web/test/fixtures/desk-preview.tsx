"use client";

import { taskAssigneeAt, weeklyDates } from "@dayweave/contracts";
import { memberIdSchema } from "@dayweave/contracts/identifiers";
import { taskOverlapIndex } from "@dayweave/contracts/task-overlap";
import { useState } from "react";
import { useText } from "@/lib/i18n";
import { Desk } from "@/features/families/components/task/Desk";
import type { Item, Person } from "@/features/families/components/task/Desk/types";
import album from "./album.webp";

const today = "2026-12-30";

function sample(en: boolean) {
  const people: Person[] = ["小林", "陈晨", "外婆", "阿满"].map((name, i) => ({
    name: en ? ["Lin", "Chen", "Grandma", "Mia"][i] : name, id: memberIdSchema.parse("00000000-0000-4000-8000-00000000000" + i), portrait: i,
  }));
  const steps = (group: number, ...titles: string[]) => titles.map((title, i) => ({
    stepId: `00000000-0000-4000-8000-0000000000${group}${i}`, title, done: i === 0,
  }));
  const rows: (Pick<Item, "title" | "category"> & Partial<Item>)[] = [
    { title: en ? "Project sync" : "项目讨论", category: "其他", time: "16:00", endTime: "17:00", person: people[0] },
    { title: en ? "Family reading" : "亲子阅读", category: "孩子", date: "2026-12-29", time: "09:00", endTime: "10:00", person: people[0] },
    { title: en ? "Visit a client" : "客户拜访", category: "其他", date: "2026-12-29", time: "09:30", endTime: "12:00", person: people[1] },
    { title: en ? "Craft class" : "阿满的手工课", category: "孩子", time: "15:30", endTime: "16:30", person: people[3] },
    { title: en ? "Pick up Mia" : "接阿满放学", category: "孩子", time: "16:30", endTime: "17:30", person: people[0] },
    { title: en ? "Drop Mia off" : "送阿满去幼儿园", category: "孩子", time: "07:40", person: people[1], completed: true },
    { title: en ? "Bring in the laundry" : "收阳台上的衣服", category: "家务", time: "11:00", person: people[2] },
    { title: en ? "Collect the parcel" : "取门口的快递", category: "家务", time: "17:30" },
    { title: en ? "Clear the table" : "一起收拾餐桌", category: "家务", time: "19:00", person: people[3] },
    { title: en ? "Shop for dinner" : "去超市买晚餐食材", category: "采购", time: "15:30", endTime: "16:15", person: people[1],
      steps: steps(1, en ? "4 tomatoes" : "番茄 4 个", en ? "500 g beef" : "牛肉 500 克", en ? "Eggs" : "鸡蛋一盒", en ? "Milk" : "鲜牛奶") },
    { title: en ? "Pack for the picnic" : "准备周末野餐清单", category: "出游", time: "20:30", person: people[0],
      steps: steps(2, en ? "Blanket" : "野餐垫", en ? "Sandwiches" : "三明治", en ? "Kite" : "风筝") },
    { title: en ? "Take Mia to art class" : "带阿满去上绘画课", category: "孩子", date: "2026-12-31", time: "08:30", person: people[1] },
    { title: en ? "Art class" : "阿满的绘画课", category: "孩子", date: "2026-12-31", time: "09:00", person: people[3] },
    { title: en ? "Buy fruit" : "买水果", category: "采购", date: "2027-01-01", person: people[2] },
    { title: en ? "Picnic by the lake" : "去湖边野餐", category: "出游", date: "2027-01-02", person: people[0] },
    { title: en ? "Tidy the closet" : "整理储物间", category: "家务", date: null, person: people[0] },
    { title: en ? "Borrow picture books" : "借绘本", category: "孩子", date: null, person: people[3] },
  ];
  const initial: Item[] = rows.map((row, i) =>
    ({ taskId: String(i), version: 1, completed: false, date: today, assigneeId: row.person ? memberIdSchema.parse(row.person.id) : null, ...row }));

  return { initial, people };
}

const chinese = sample(false);
const english = sample(true);

export function Preview() {
  const { en, t } = useText();
  const { initial, people } = en ? english : chinese;
  const [items, setItems] = useState(initial);
  const update = (next: Item) => setItems((old) => old.map((item) => item.taskId === next.taskId ? next : item));

  const overlaps = taskOverlapIndex(items);

  // 只替换内置示例的文案，保留演示中的认领、勾选和手动新增内容。
  const localized = items.map((item) => {
    const example = initial.find((row) => row.taskId === item.taskId);
    const person = people.find((p) => p.id === item.assigneeId);
    const count = overlaps.count(item);

    return {
      ...item, person,
      title: item.version === 1 && example ? example.title : item.title,
      conflict: count ? t("sameTime", { count }) : undefined,
      steps: item.steps?.map((step) => ({
        ...step, title: item.version === 1
          ? example?.steps?.find((entry) => entry.stepId === step.stepId)?.title ?? step.title : step.title,
      })),
    };
  });

  return (
    <div style={{ "--portraits": `url(${album.src})` } as React.CSSProperties}>
      <Desk title={en ? "Lakeside" : "晴川小屋"} items={localized} people={people} today={today} busy={false}
        demo edit={async (item, draft) => {
          const { title, date, category, time, endTime, assigneeId } = draft;
          const steps = draft.steps.map(({ stepId, title }) => ({
            title, stepId: stepId ?? crypto.randomUUID(),
            done: item.steps?.find((step) => step.stepId === stepId)?.done ?? false,
          }));
          update({ ...item, title, category, date, time, endTime, assigneeId, steps, version: item.version + 1 });
          return "";
        }}
        change={(item, completed) => update({ ...item, completed })}
        step={(item, stepId, done) => update({
          ...item, steps: item.steps?.map((step) => step.stepId === stepId ? { ...step, done } : step),
        })}
        generate={async (text) => ({
          title: text.replace(/^明天|\s+tomorrow[.!?]?$/i, ""), date: /^明天|\btomorrow[.!?]?$/i.test(text) ? "2026-12-31" : today,
          category: /买|超市|buy|shop/i.test(text) ? "采购" : /放学|school/i.test(text) ? "孩子" : /野餐|picnic/i.test(text) ? "出游" : "家务",
        })}
        save={async (draft) => {
          const dates = draft.weeklyCount ? weeklyDates(draft.date, draft.weeklyCount) : [draft.date];
          const seriesId = crypto.randomUUID();
          const created = dates.map((date, index) => ({
            ...draft, date, assigneeId: taskAssigneeAt(draft, index),
            weekly: dates.length > 1 ? { seriesId, index: index + 1, count: dates.length } : undefined,
            steps: draft.steps?.map((title) => ({ stepId: crypto.randomUUID(), title, done: false })),
            version: 1, completed: false, taskId: crypto.randomUUID(),
          }));
          setItems((old) => [...created, ...old]);
          return draft;
        }}
      />
    </div>
  );
}
