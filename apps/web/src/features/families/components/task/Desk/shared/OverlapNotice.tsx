import type { FamilyTask } from "@dayweave/contracts";
import { CalendarClock } from "lucide-react";
import { useText } from "@/lib/i18n";
import motion from "./motion.module.css";

type Props = { id?: string; tasks: FamilyTask[]; name?: string; self?: boolean; date?: string };

export function OverlapNotice({ id, tasks, name, self, date }: Props) {
  const { t } = useText();

  if (!tasks.length) {
    return null;
  }

  return (
    <div id={id} role="status" className={`${motion.preview} flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-900`}>
      <CalendarClock aria-hidden size={16} className="mt-0.5 shrink-0" />
      <div className="min-w-0 wrap-anywhere">
        <p className="font-medium">
          {date && <time dateTime={date} className="mr-2 tabular-nums">{date}</time>}
          {self ? t("sameTimeSelf") : t("sameTimeOwner", { name: name ?? t("staleMember") })}
        </p>
        <ul className="mt-1 max-h-24 overflow-auto overscroll-contain text-slate-700">
          {tasks.map((task) => (
            <li key={task.taskId} className="flex gap-2">
              <time className="text-amber-800 tabular-nums">{task.time}{task.endTime && `–${task.endTime}`}</time>
              <span>{task.title}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
