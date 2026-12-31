import { useState, type FormEvent } from "react";
import { Button } from "@base-ui/react/button";
import { Collapsible } from "@base-ui/react/collapsible";
import { memberIdSchema } from "@dayweave/contracts/identifiers";
import { winningDates, type FamilyPoll, type PollSchedule } from "@dayweave/contracts/polls";
import { CategoryIcon } from "@dayweave/ui/web/category-icon";
import { control, TaskField, TaskInput } from "@dayweave/ui/web/task-fields";
import { CalendarPlus, ChevronDown, UsersRound } from "lucide-react";
import { formatCalendarDay } from "@/lib/i18n/calendar-day";
import { useText } from "@/lib/i18n/language";
import { taskLabels } from "../shared/labels";
import motion from "../shared/motion.module.css";
import type { Person } from "../types";

export type Scheduling = {
  busy: boolean;
  people: Person[];
  schedule: (id: string, draft: PollSchedule) => Promise<boolean>;
};

type Props = Scheduling & {
  poll: FamilyPoll;
};

const select = `${control} cursor-pointer truncate`;

export function PollSchedulePanel({ poll, people, busy, schedule }: Props) {
  const { t, locale } = useText();
  const labels = taskLabels(t);
  const dates = winningDates(poll);
  const [open, setOpen] = useState(false);
  // 只在唯一最高票时预选。并列时，本人的投票不代表全家的决定。
  const [date, setDate] = useState(dates.length === 1 ? dates[0] : "");
  const [time, setTime] = useState("");
  const [member, setMember] = useState("");
  const assigneeId = memberIdSchema.safeParse(people.find((person) => person.id === member)?.id).data;
  const stale = !!member && !assigneeId;
  const ready = !busy && !stale && dates.includes(date);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (ready) {
      void schedule(poll.pollId, { date, time: time || null, assigneeId: assigneeId ?? null });
    }
  }

  function day(value: string) {
    return formatCalendarDay(value, locale, "withWeekday");
  }

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen}>
      <Collapsible.Trigger disabled={busy}
        className="group ml-auto flex min-h-9 items-center gap-1.5 rounded-lg bg-blue-50 px-3 text-sm font-medium text-blue-700 enabled:hover:bg-blue-100">
        <CalendarPlus size={16} aria-hidden />{t(open ? "pollCollapse" : "pollSchedule")}
        <ChevronDown size={14} aria-hidden className="group-aria-expanded:rotate-180" />
      </Collapsible.Trigger>
      <Collapsible.Panel className={motion.reveal}>
        <form aria-label={t("pollSchedule")} onSubmit={submit} className="mt-2 rounded-xl bg-slate-50 p-3">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px] font-medium">
            <CategoryIcon category="出游" size={17} />{t("outingsShort")}
            <span className="ml-auto flex items-center gap-1 text-xs text-slate-600">
              <UsersRound size={14} aria-hidden />{t("familyShared")}
            </span>
          </div>
          <fieldset disabled={busy} className="grid min-w-0 grid-cols-2 gap-2.5 @min-[560px]/center:grid-cols-[1.5fr_1fr_1.2fr]">
            <div className="col-span-2 min-w-0 @min-[560px]/center:col-span-1">
              {dates.length === 1 ? (
                <div>
                  <span className="mb-1.5 block text-xs text-slate-500">{labels.date}</span>
                  <time dateTime={date} className="flex min-h-9 items-center text-sm font-medium">{day(date)}</time>
                </div>
              ) : (
                <TaskField label={labels.date}>
                  <select required aria-label={labels.scheduleDate} className={select} value={date}
                    onChange={(event) => setDate(event.target.value)}>
                    <option disabled value="">{t("pollPickDate")}</option>
                    {dates.map((value) => <option key={value} value={value}>{day(value)}</option>)}
                  </select>
                </TaskField>
              )}
            </div>
            <TaskField label={labels.time}>
              <TaskInput type="time" aria-label={labels.scheduleTime} value={time} onChange={(event) => setTime(event.target.value)} />
            </TaskField>
            <TaskField label={labels.assignee}>
              <select aria-label={labels.assignee} aria-invalid={stale} className={select} value={member}
                onChange={(event) => setMember(event.target.value)}>
                <option value="">{labels.unassigned}</option>
                {stale && <option disabled value={member}>{labels.stale}</option>}
                {people.map(({ id, name }, index) => (
                  <option key={id} value={id}>
                    {[labels.unassigned, labels.stale].includes(name) ? labels.memberName(name) : name}{index === 0 && labels.self}
                  </option>
                ))}
              </select>
            </TaskField>
          </fieldset>
          {stale && <p role="alert" className="mt-2 text-xs text-amber-800">{t("pollReselect")}</p>}
          <Button type="submit" disabled={!ready}
            className="mt-3 ml-auto flex min-h-9 rounded-lg bg-[#3970f5] px-4 text-sm font-medium text-white enabled:hover:bg-[#2e61df]">
            {t("pollCreate")}
          </Button>
        </form>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
