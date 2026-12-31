import { useText } from "@/lib/i18n/language";
import { CalendarCheck, ChevronRight } from "lucide-react";
import { Avatar } from "../shared/avatar";
import motion from "../shared/motion.module.css";
import type { Item } from "../types";

type Props = { items: Item[]; viewer: string; busy: boolean; inspect: (item: Item) => void };

export function HandoffList({ items, viewer, busy, inspect }: Props) {
  const { t } = useText();

  if (!items.length) {
    return (
      <div role="status" className={`${motion.preview} flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-10 text-slate-600`}>
        <CalendarCheck size={19} aria-hidden className="text-emerald-700" />{t("handoffEmpty")}
      </div>
    );
  }

  return [true, false].map((incoming) => {
    const group = items.filter((item) => (item.handoffTo === viewer) === incoming);
    const heading = t(incoming ? "handoffInbox" : "handoffSent");

    return group.length > 0 && (
      <section key={heading} aria-label={heading} className={`${motion.preview} mb-5 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs`}>
        <h3 className="px-2 py-1.5 text-sm font-semibold">{heading}</h3>
        {group.map((item) => {
          const person = incoming ? item.person : item.recipient;
          const name = person?.name ?? t("staleMember");

          return (
            <button key={item.taskId} disabled={busy} onClick={() => inspect(item)}
              className="w-full gap-3 rounded-xl px-2 py-3 text-left enabled:hover:bg-slate-50">
              {person && <Avatar person={person} size={32} />}
              <span className="grid min-w-0 flex-1">
                <strong className="truncate font-medium" title={item.title}>{item.title}</strong>
                <span className="text-xs text-slate-500">{item.date ?? t("unscheduled")} {item.time} {item.weekly && t("occurrence", item.weekly)}</span>
              </span>
              <span className={`max-w-[40%] truncate rounded-md px-2 py-1 text-xs ${incoming ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-600"}`}>
                {t(incoming ? "askedBy" : "awaitingReply", { name })}
              </span>
              <ChevronRight aria-hidden size={16} className="text-slate-400" />
            </button>
          );
        })}
      </section>
    );
  });
}
