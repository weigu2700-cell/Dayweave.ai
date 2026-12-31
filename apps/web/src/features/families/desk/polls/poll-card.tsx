import { useState } from "react";
import { Button } from "@base-ui/react/button";
import type { FamilyPoll, PollChange } from "@dayweave/contracts/polls";
import { ConfirmAction } from "@dayweave/ui/web/confirm-action";
import { CalendarDays, Check } from "lucide-react";
import { useText } from "@/lib/i18n/language";
import motion from "../shared/motion.module.css";
import { PollSchedulePanel, type Scheduling } from "./poll-schedule";

type Props = Scheduling & {
  poll: FamilyPoll;
  change: (id: string, change: PollChange) => Promise<boolean>;
};

export function PollCard({ poll, busy, change, people, schedule }: Props) {
  const { t, locale } = useText();
  const [draft, setDraft] = useState<string>();
  const { pollId, title, counts, closed, choice } = poll;
  const selected = closed ? choice : draft ?? choice;
  const total = counts.reduce((sum, count) => sum + count, 0);
  const highest = Math.max(...counts);
  const tied = counts.filter((count) => count === highest).length > 1;
  const format = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC", year: "numeric", month: "short", day: "numeric", weekday: "short",
  });

  async function vote() {
    if (selected && await change(pollId, { action: "vote", date: selected })) {
      setDraft(undefined);
    }
  }

  return (
    <section aria-label={title} className={`${motion.preview} grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs`}>
      <header className="flex items-start gap-2">
        <CalendarDays aria-hidden size={18} className="mt-0.5 shrink-0 text-blue-600" />
        <h4 className="min-w-0 flex-1 font-semibold wrap-anywhere">{title}</h4>
        <span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">
          {closed ? t("pollClosed") : t(choice ? "pollVoted" : "pollPending")}
        </span>
      </header>
      <fieldset disabled={busy || closed} aria-label={title} className="grid min-w-0 gap-2">
        {poll.dates.map((date, index) => {
          const votes = counts[index];
          const winner = closed && votes > 0 && votes === highest;
          const day = format.format(new Date(date + "T00:00:00Z"));

          return (
            <label key={date} className="relative isolate flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] has-checked:ring-1 has-checked:ring-blue-500 has-enabled:cursor-pointer has-enabled:hover:bg-blue-50">
              <span aria-hidden style={{ width: `${total ? 100 * votes / total : 0}%` }}
                className="absolute inset-y-0 left-0 -z-10 rounded-xl bg-blue-100/70 motion-safe:transition-[width]" />
              <input type="radio" name={pollId} aria-label={`${day} · ${date}`} value={date}
                aria-describedby={`${pollId}-votes-${index}`} checked={date === selected}
                onChange={() => setDraft(date)} className="m-0 size-4 shrink-0 cursor-inherit accent-blue-600" />
              <time dateTime={date} className="tabular-nums">{day}</time>
              {choice === date && (
                <span className="flex items-center gap-1 text-xs text-blue-800">
                  <Check size={14} aria-hidden />{t("pollMine")}
                </span>
              )}
              {winner && <strong className="text-xs text-emerald-800">{t(tied ? "pollTied" : "pollWinner")}</strong>}
              <span id={`${pollId}-votes-${index}`} className="ml-auto text-slate-700 tabular-nums">
                {t("pollVotes", { count: votes })}
              </span>
            </label>
          );
        })}
      </fieldset>
      {closed && !total && <p className="text-sm text-slate-500">{t("pollNone")}</p>}
      {poll.scheduled ? (
        <span role="status" className="ml-auto flex items-center gap-1.5 text-sm font-medium text-emerald-800">
          <Check size={16} aria-hidden />{t("pollScheduled")}
        </span>
      ) : poll.canSchedule && (
        <PollSchedulePanel poll={poll} busy={busy} people={people} schedule={schedule} format={format} />
      )}
      {!closed && (
        <fieldset disabled={busy} className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          {poll.canClose && (
            <ConfirmAction destructive={false} label={t("pollEnd")} title={t("pollEndTitle")}
              description={t("pollEndInfo", { title })} cancelLabel={t("cancel")} confirmLabel={t("pollConfirm")}
              onConfirm={() => void change(pollId, { action: "close" })} />
          )}
          <Button disabled={!selected || selected === choice} onClick={vote}
            className="min-h-9 rounded-lg bg-[#3970f5] px-4 text-sm font-medium text-white enabled:hover:bg-[#2e61df]">
            {t(choice ? "pollChange" : "pollVote")}
          </Button>
        </fieldset>
      )}
    </section>
  );
}
