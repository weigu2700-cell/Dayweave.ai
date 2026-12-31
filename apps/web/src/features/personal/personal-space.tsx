"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { CalendarDays, LockKeyhole, Plus, RefreshCw } from "lucide-react";
import { createPersonalPlan, type NewPersonalPlan } from "@dayweave/contracts/personal-plans";
import { routes } from "@/config/routes";
import { useText } from "@/lib/i18n/language";
import { addPlan, setCompleted } from "./api";
import { usePlans } from "./use-plans";

export function PersonalSpace() {
  const { t } = useText();
  const { plans, token, save, refresh, busy, error } = usePlans();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [attempt, setAttempt] = useState<NewPersonalPlan>();
  const input = useRef<HTMLInputElement>(null);
  const retry = attempt && attempt.title === title.trim() && attempt.date === (date || null)
    && attempt.time === (time || null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const draft = createPersonalPlan.safeParse({
      planId: retry ? attempt.planId : crypto.randomUUID(),
      title, date: date || null, time: time || null,
    });

    if (!draft.success) {
      setInvalid(true);
      return;
    }

    setInvalid(false);
    setAttempt(draft.data);

    if (await save(() => addPlan(token, draft.data))) {
      setAttempt(undefined);
      setTitle("");
      setDate("");
      setTime("");
      requestAnimationFrame(() => input.current?.focus());
    }
  }

  return (
    <section className="mx-auto mt-4 max-w-3xl">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1>{t("personalSpace")}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <LockKeyhole size={14} aria-hidden />{t("onlyMe")}
          </p>
        </div>
        <Link href={routes.families} className="text-sm font-semibold text-pine hover:underline">{t("backFamilies")}</Link>
      </div>
      <form className="panel" onSubmit={submit} autoComplete="off">
        <fieldset disabled={busy || !plans} className="grid min-w-0 gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <input ref={input} required aria-label={t("title")} placeholder={t("planPlaceholder")}
            className="mt-0 border-0 border-b border-line px-1 text-lg sm:col-span-3"
            value={title} onChange={(e) => setTitle(e.target.value)} />
          <label className="min-w-0">{t("scheduleDate")}
            <input type="date" value={date} onChange={(e) => {
              setDate(e.target.value);

              if (!e.target.value) {
                setTime("");
              }
            }} />
          </label>
          <label className="min-w-0">{t("scheduleTime")}
            <input type="time" disabled={!date} value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <button className="primary flex h-12 items-center justify-center gap-2" disabled={!title.trim()}>
            <Plus size={18} aria-hidden />{t(retry ? "retrySave" : "addPlan")}
          </button>
        </fieldset>
        {invalid && <p role="alert" className="mt-3">{t("invalidPlan")}</p>}
      </form>
      <div className="mt-7 mb-3 flex items-center justify-between">
        <h2>{t("personalPlans")}</h2>
        <button className="flex items-center gap-2 bg-transparent" disabled={busy} onClick={() => void refresh()}>
          <RefreshCw size={15} aria-hidden />{t("refresh")}
        </button>
      </div>
      {error && <p role="alert" className="mb-3">{t(error)}</p>}
      {!plans && !error && <p role="status">{t("loading")}</p>}
      {plans?.length === 0 && (
        <div className="panel grid justify-items-center gap-2 py-10 text-center">
          <CalendarDays className="mb-1 text-pine" aria-hidden />
          <strong>{t("noPlans")}</strong>
          <p className="text-sm text-muted">{t("noPlansHint")}</p>
        </div>
      )}
      {plans && [false, true].map((completed) => {
        const group = plans.filter((plan) => plan.completed === completed);

        if (!group.length) {
          return null;
        }

        return (
          <section key={String(completed)} className="panel mb-4">
            <h3 className="mb-2 text-sm font-semibold text-muted">{t(completed ? "done" : "openPlans")} · {group.length}</h3>
            <ul className="divide-y divide-line">
              {group.map((plan) => (
                <li key={plan.planId}>
                  <label className="flex min-h-14 cursor-pointer items-center gap-3 py-3">
                    <input type="checkbox" aria-label={plan.title} checked={completed} disabled={busy}
                      className="m-0 size-5 shrink-0 accent-pine"
                      onChange={() => void save(() => setCompleted(token, plan.planId, !completed))} />
                    <span className={`min-w-0 flex-1 wrap-anywhere ${completed ? "text-muted line-through" : ""}`}>
                      {plan.title}
                    </span>
                    <span className="text-xs text-muted tabular-nums">{plan.date ?? t("unscheduled")} {plan.time}</span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </section>
  );
}
