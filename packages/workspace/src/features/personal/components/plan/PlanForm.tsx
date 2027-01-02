import { useMemo, useRef, useState, type FormEvent, type RefObject } from "react";
import { Check, Clock3, Plus } from "lucide-react";
import { createPersonalPlan, type NewPersonalPlan, type PersonalPlan } from "@dayweave/contracts/personal-plans";
import { useText } from "@/lib/i18n";
import { addPlan, changePlan } from "../../api/plans";
import { recipientLabels, scopeLabel } from "../../utils/shareLabels";
import type { PlanState } from "../../hooks/usePlans";

type Props = {
  state: PlanState;
  editing?: PersonalPlan;
  moveTo?: string;
  selected?: string;
  daily?: boolean;
  titleRef?: RefObject<HTMLInputElement | null>;
  close?: () => void;
};

export function PlanForm({ state, editing, titleRef, close, moveTo, selected, daily }: Props) {
  const { t } = useText();
  const { plans, token, busy, save } = state;
  const [title, setTitle] = useState(editing?.title ?? "");
  // 空表单跟随“今天”，开始输入后固定日期。空字符串表示主动清除日期。
  const [draftDate, setDate] = useState(moveTo ?? editing?.date ?? undefined);
  const date = draftDate ?? selected ?? "";
  const [time, setTime] = useState(moveTo === "" ? "" : editing?.time ?? "");
  const [version, setVersion] = useState(editing?.version);
  const [invalid, setInvalid] = useState(false);
  const [attempt, setAttempt] = useState<NewPersonalPlan>();
  const input = useRef<HTMLInputElement>(null);
  const retry = attempt && attempt.title === title.trim() && attempt.date === (date || null)
    && attempt.time === (time || null);
  // 读取最新内容只用于核对，用户明确确认后才允许按新版本提交原草稿。
  const latest = editing && plans?.find((plan) => plan.planId === editing.planId);
  const recipients = state.available && latest?.grants.length ? state.people : undefined;
  const names = useMemo(() => recipients && recipientLabels(recipients), [recipients]);
  const disabled = busy || !plans || (!!editing && !state.available);
  const changed = !!editing && latest?.version !== version;
  const unchanged = latest && latest.title === title.trim() && latest.date === (date || null)
    && latest.time === (time || null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (changed || unchanged || disabled) {
      return;
    }

    const draft = createPersonalPlan.safeParse({
      planId: editing?.planId ?? (retry ? attempt.planId : crypto.randomUUID()),
      title, date: date || null, time: time || null,
    });
    setInvalid(!draft.success);

    if (!draft.success) {
      return;
    }

    if (editing && version !== undefined) {
      const { planId, ...fields } = draft.data;

      if (await save(() => changePlan(token, planId, { ...fields, version }))) {
        close?.();
      }

      return;
    }

    setAttempt(draft.data);

    if (await save(() => addPlan(token, draft.data), true)) {
      setAttempt(undefined);
      setTitle("");
      setDate(undefined);
      setTime("");
      requestAnimationFrame(() => input.current?.focus());
    }
  }

  return (
    <form className={editing ? "mt-5" : "plan-composer"} onSubmit={submit} autoComplete="off">
      {names && latest && (
        <aside className="mb-4 rounded-xl bg-mint p-4 text-sm text-pine">
          <strong>{t("sharedEditNotice")}</strong>
          <p>{latest.date ?? t("unscheduled")} {latest.time} → {date || t("unscheduled")} {time}</p>
          {latest.grants.map(({ recipientId, scope }) => {
            const name = names.get(recipientId);

            return name && <p key={recipientId} className="mt-1 wrap-anywhere">{name} — {scopeLabel(scope, t, !!time)}</p>;
          })}
        </aside>
      )}
      <fieldset disabled={disabled} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <input ref={titleRef ?? input} required aria-label={t("title")} placeholder={t("planPlaceholder")}
          className="mt-0 border-0 border-b border-line px-1 text-base sm:col-span-2"
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) {
              event.preventDefault();
            }
          }}
          value={title} onChange={(e) => {
            setDate(date);
            setTitle(e.target.value);
          }} />
        <label className="min-w-0" data-today={daily && selected === date}><span>{t("scheduleDate")}</span>
          <input type="date" value={date} onChange={(e) => {
            setDate(e.target.value);

            if (!e.target.value) {
              setTime("");
            }
          }} />
          {daily && selected === date && <b aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium">{t("today")}</b>}
        </label>
        <label className="min-w-0"><span>{t("scheduleTime")}</span>
          {!editing && !date && <Clock3 aria-hidden size={15} className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400" />}
          <input type="time" disabled={!date} value={time} onChange={(e) => {
            setDate(date);
            setTime(e.target.value);
          }} />
        </label>
        {invalid && <p role="alert" className="sm:col-span-2">{t("invalidPlan")}</p>}
        {changed && (
          <div className="grid gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950 sm:col-span-2" role="alert">
            {latest ? (
              <>
                <p>{t("reviewPlanHint")}</p>
                <strong className="wrap-anywhere">{latest.title} · {latest.date ?? t("unscheduled")} {latest.time}</strong>
                <button type="button" className="justify-self-start" onClick={() => {
                  state.clearError();
                  setVersion(latest.version);
                }}>{t("reviewPlan")}</button>
              </>
            ) : t("planGone")}
          </div>
        )}
        <div className="flex justify-end gap-2 sm:col-span-2">
          {editing && <button type="button" className="bg-transparent" onClick={close}>{t("cancel")}</button>}
          <button className="primary flex items-center justify-center gap-2 px-5" disabled={!title.trim() || changed || unchanged}>
            {editing ? <Check size={18} aria-hidden /> : <Plus size={18} aria-hidden />}
            {t(editing ? "savePlan" : retry ? "retrySave" : "addPlan")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
