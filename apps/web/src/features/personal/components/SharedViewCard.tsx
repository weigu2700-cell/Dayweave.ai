import type { SharedView } from "@dayweave/contracts/personal-plans";
import { CalendarClock, Circle, CircleCheck } from "lucide-react";
import { useText } from "@/lib/i18n/language";

export function SharedViewCard({ item }: { item: SharedView }) {
  const { t } = useText();
  const title = item.mode === "busy" ? t("sharedBusy") : item.title;
  const completed = item.mode === "details" ? item.completed : undefined;
  const Status = completed ? CircleCheck : Circle;

  return (
    <article className="grid min-w-0 gap-2 rounded-xl border border-line bg-white p-4 wrap-anywhere shadow-[0_1px_3px_#25315b08]">
      <p className="text-xs font-medium text-muted">
        <bdi>{item.familyName}</bdi> · <bdi>{item.senderName}</bdi>
      </p>
      {title && <strong className="leading-snug" dir="auto">{title}</strong>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-pine empty:hidden">
        {item.date !== undefined && (
          <span className="flex items-center gap-2 tabular-nums">
            <CalendarClock size={16} aria-hidden />{item.date ?? t("unscheduled")} {item.time}
          </span>
        )}
        {completed !== undefined && (
          <span className="flex items-center gap-2">
            <Status size={16} aria-hidden />{t(completed ? "done" : "openPlans")}
          </span>
        )}
      </div>
    </article>
  );
}
