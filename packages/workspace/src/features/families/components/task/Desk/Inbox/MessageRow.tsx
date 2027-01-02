import { ArrowRight, ArrowRightLeft, CalendarClock, Check, CircleCheck, CircleMinus, UserMinus, UserPlus } from "lucide-react";
import { useId } from "react";
import type { InboxMessage } from "@dayweave/contracts/notifications";
import { formatCalendarDay } from "@dayweave/i18n/calendar";
import { useText } from "@/lib/i18n";

type Props = {
  item: InboxMessage;
  today: string;
  busy: boolean;
  read: (item: InboxMessage) => void;
  inspect: (item: InboxMessage) => void;
};

const events = {
  request: [ArrowRightLeft, "inboxRequest"],
  past: [CircleMinus, "inboxPast"],
  accepted: [CircleCheck, "inboxTook"],
  rejected: [CircleMinus, "inboxDeclined"],
  assigned: [UserPlus, "inboxAssigned"],
  unassigned: [UserMinus, "inboxUnassigned"],
  rescheduled: [CalendarClock, "inboxRescheduled"],
} as const;

const outcomes = {
  pending: null,
  assigned: null,
  unassigned: null,
  rescheduled: null,
  accepted: "inboxAccepted",
  rejected: "inboxRejected",
  withdrawn: "inboxWithdrawn",
  invalid: "inboxInvalid",
} as const;

export function MessageRow({ item, today, busy, read, inspect }: Props) {
  const { t, locale } = useText();
  const titleId = useId();
  const { id, kind, title, date, time, status, actorName, createdAt } = item;
  const pending = kind === "request" && status === "pending";
  const unread = !item.readAt && (kind !== "request" || pending);
  const [Icon, action] = events[kind === "request" && !pending ? "past" : kind];
  const color = pending || kind === "assigned" ? "bg-mint text-pine"
    : status === "accepted" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-muted";
  const assignment = kind === "assigned" || kind === "unassigned" || kind === "rescheduled";
  const outcome = kind === "request" && outcomes[status];
  const received = new Date(createdAt);
  const when = date ? date === today ? t("today") : formatCalendarDay(date, locale, "monthDay") : t("unscheduled");

  return (
    <article tabIndex={-1} data-notification={id} className="flex scroll-mt-8 items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
      <div className={`relative grid size-8 shrink-0 place-items-center rounded-full ${color}`}>
        <Icon size={16} aria-hidden />
        {unread && <span className="absolute top-0 right-0 size-2 rounded-full bg-indigo-600 ring-2 ring-white">
          <span className="sr-only">{t("inboxUnread")}</span>
        </span>}
      </div>
      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-2 text-xs text-muted">
          <h4 className="min-w-0 flex-1 truncate" title={t(action, { name: actorName })}>{t(action, { name: actorName })}</h4>
          <time className="shrink-0 tabular-nums" dateTime={createdAt} title={received.toLocaleString(locale)}>
            {received.toLocaleString(locale, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
          </time>
        </header>
        <p id={titleId} title={title} className="mt-0.5 line-clamp-2 text-sm font-semibold wrap-anywhere">{title}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
          <span className="mr-auto tabular-nums">{when} {time}{item.endTime && `–${item.endTime}`}</span>
          {assignment && item.responsible !== undefined && (
            <span className="font-medium">{t(item.responsible ? "inboxMine" : "inboxNotMine")}</span>
          )}
          {unread && <button data-read aria-describedby={titleId} className="min-h-7 gap-1 px-1.5" disabled={busy} onClick={() => read(item)}>
            <Check aria-hidden size={13} />{t("inboxRead")}
          </button>}
          {pending ? (
            <button data-inspect aria-describedby={titleId} className="min-h-7 gap-1 rounded-lg bg-mint px-2 font-medium text-pine"
              disabled={busy} onClick={() => inspect(item)}>
              {t("inboxInspect")}<ArrowRight size={13} aria-hidden />
            </button>
          ) : outcome && <span>{t(outcome)}</span>}
        </div>
      </div>
    </article>
  );
}
