import { useRef, useState } from "react";
import { Button } from "@base-ui/react/button";
import { createPollSchema, type CreatePoll } from "@dayweave/contracts/polls";
import { TaskInput } from "@dayweave/ui/web/task-fields";
import { CalendarPlus, UsersRound, X } from "lucide-react";
import { useText } from "@/lib/i18n/language";

type Props = { create: (draft: CreatePoll) => Promise<boolean>; busy: boolean; close: () => void };

export function PollForm({ create, busy, close }: Props) {
  const { t } = useText();
  const [fields, setFields] = useState({ title: "", dates: ["", ""] });
  const { title, dates } = fields;
  const [invalid, setInvalid] = useState(false);
  const submission = useRef<string | null>(null);
  const filled = dates.filter(Boolean);
  const duplicate = new Set(filled).size !== filled.length;

  function edit(next: Partial<typeof fields>) {
    setFields({ ...fields, ...next });
    setInvalid(false);
    submission.current = null;
  }

  async function publish() {
    // 原样重试复用提交标识，避免丢失响应后重复发布。
    submission.current ??= crypto.randomUUID();
    const draft = createPollSchema.safeParse({ pollId: submission.current, title, dates });

    if (!draft.success) {
      setInvalid(true);
      return;
    }

    if (await create(draft.data)) {
      close();
    }
  }

  return (
    <form className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      onSubmit={(event) => {
        event.preventDefault();
        void publish();
      }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <label className="grid gap-1.5">
          {t("pollTitle")}
          <TaskInput autoFocus required placeholder={t("pollExample")} value={title}
            onChange={(event) => edit({ title: event.target.value })} />
        </label>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-2">
          {dates.map((date, index) => (
            <div key={index} className="flex min-w-0 items-center gap-1">
              <TaskInput type="date" required value={date} aria-label={t("pollDate", { number: index + 1 })}
                onChange={(event) => edit({ dates: dates.map((value, i) => i === index ? event.target.value : value) })} />
              {dates.length > 2 && (
                <Button aria-label={t("pollRemove", { number: index + 1 })}
                  className="size-8 shrink-0 text-slate-500 enabled:hover:bg-rose-50 enabled:hover:text-rose-700"
                  onClick={() => edit({ dates: dates.filter((_, i) => index !== i) })}><X size={15} aria-hidden /></Button>
              )}
            </div>
          ))}
        </div>
        {(duplicate || invalid) && <p role="alert">{t(duplicate ? "pollDuplicate" : "pollInvalid")}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {dates.length < 6 && (
            <Button className="min-h-9 gap-1 px-2 text-[13px] text-blue-700 enabled:hover:bg-blue-50"
              onClick={() => edit({ dates: [...dates, ""] })}><CalendarPlus aria-hidden size={15} />{t("pollAdd")}</Button>
          )}
          <span className="ml-auto flex items-center gap-1 text-xs text-slate-500">
            <UsersRound size={14} aria-hidden />{t("familyShared")}
          </span>
          <Button type="submit" disabled={duplicate} className="min-h-9 rounded-lg bg-[#3970f5] px-3 text-sm font-medium text-white enabled:hover:bg-[#2e61df]">
            {t("publishPoll")}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
