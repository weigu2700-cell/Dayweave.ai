import type { SharedView } from "@dayweave/contracts/personal-plans";
import { CalendarClock, Circle, CircleCheck, Inbox } from "lucide-react";
import { useText } from "@/lib/i18n/language";
import type { usePlans } from "./use-plans";

export function SharedInbox({ state }: { state: ReturnType<typeof usePlans> }) {
  const { t } = useText();
  const { available, received, plans, error } = state;
  const message = available ? "noShares" : error || plans ? "sharesHidden" : "loading";

  if ((available && !received.length) || (!available && !error && !plans)) {
    return null;
  }

  return (
    <section aria-label={t("sharedInbox")} className="mt-5 min-w-0 border-t border-line py-5">
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Inbox size={19} className="text-desk-blue" aria-hidden />
        <h2 className="text-base">{t("sharedInbox")}</h2>
        <span className="ml-auto text-xs text-muted">{t("sharedReadOnly")}</span>
      </div>
      {available && received.length ? (
        <ul className="grid gap-3">
          {received.map((item, index) => <li key={index} className="min-w-0"><SharedViewCard item={item} /></li>)}
        </ul>
      ) : <p className="py-3 text-center text-sm text-muted">{t(message)}</p>}
    </section>
  );
}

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
