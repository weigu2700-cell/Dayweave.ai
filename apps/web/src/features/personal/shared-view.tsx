import type { SharedView } from "@dayweave/contracts/personal-plans";
import { CalendarClock, Circle, CircleCheck } from "lucide-react";
import { useText } from "@/lib/i18n/language";
import type { usePlans } from "./use-plans";

export function SharedInbox({ state }: { state: ReturnType<typeof usePlans> }) {
  const { t } = useText();
  const { available, received, plans, error } = state;
  const message = available ? "noShares" : error || plans ? "sharesHidden" : "loading";

  return (
    <section aria-label={t("sharedInbox")} className="mb-6">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2>{t("sharedInbox")}</h2>
        <span className="text-sm text-muted">{t("sharedReadOnly")}</span>
      </div>
      {available && received.length ? (
        <ul className="grid max-h-72 grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-3 overflow-auto">
          {received.map((item, index) => <li key={index} className="min-w-0"><SharedViewCard item={item} /></li>)}
        </ul>
      ) : <p className="text-sm text-muted">{t(message)}</p>}
    </section>
  );
}

export function SharedViewCard({ item }: { item: SharedView }) {
  const { t } = useText();
  const title = item.mode === "busy" ? t("sharedBusy") : item.title;
  const completed = item.mode === "details" ? item.completed : undefined;
  const Status = completed ? CircleCheck : Circle;

  return (
    <article className="grid min-w-0 gap-2 rounded-2xl border border-line bg-white p-4 wrap-anywhere">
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
