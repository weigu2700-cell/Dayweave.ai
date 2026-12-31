import { Inbox } from "lucide-react";
import { useText } from "@/lib/i18n/language";
import type { PlanState } from "../hooks/usePlans";
import { SharedViewCard } from "./SharedViewCard";

export function SharedInbox({ state }: { state: PlanState }) {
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
