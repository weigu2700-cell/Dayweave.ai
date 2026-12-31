import { newGoal, goalProgress, type NewGoal, type PersonalGoal } from "@dayweave/contracts/personal-goals";
import { Check, Plus } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { useText } from "@/lib/i18n/language";
import type { GoalState } from "../../hooks/useGoals";

export function GoalForm({ state, goal, close }: { state: GoalState; goal?: PersonalGoal; close?: () => void }) {
  const { t } = useText();
  const attempt = useRef<NewGoal | undefined>(undefined);
  const [version, setVersion] = useState(goal?.version);
  const [invalid, setInvalid] = useState(false);
  const changed = goal && goal.version !== version;
  const completed = goal?.completedMinutes;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const minutes = Number(fields.get("hours")) * 60 + Number(fields.get("minutes"));

    if (goal) {
      const change = goalProgress.safeParse({ version, completedMinutes: minutes });
      setInvalid(!change.success);

      if (!changed && change.success && await state.save({ goalId: goal.goalId, ...change.data })) {
        close?.();
      }

      return;
    }

    const draft = newGoal.safeParse({
      title: fields.get("title"), deadline: fields.get("deadline") || null,
      estimatedMinutes: minutes, goalId: crypto.randomUUID(),
    });
    setInvalid(!draft.success);

    if (!draft.success) {
      return;
    }

    const prior = attempt.current;
    const { title, deadline, estimatedMinutes } = draft.data;

    if (!prior || prior.title !== title || prior.deadline !== deadline || prior.estimatedMinutes !== estimatedMinutes) {
      attempt.current = draft.data;
    }

    if (await state.save(attempt.current ?? draft.data)) {
      attempt.current = undefined;
      form.reset();
      requestAnimationFrame(() => form.querySelector("input")?.focus());
    }
  }

  return (
    <form onSubmit={submit} className={goal ? "mt-3 border-t border-line pt-3" : "mb-4 rounded-2xl border border-line bg-white p-4 shadow-sm"}>
      <fieldset disabled={state.busy || !state.goals} className="flex min-w-0 flex-wrap items-end gap-3">
        {!goal && (
          <label className="min-w-40 flex-1">{t("goalTitle")}
            <input name="title" className="h-10" required placeholder={t("goalExample")} />
          </label>
        )}
        <fieldset className="min-w-0">
          <legend className="text-sm font-medium">{t(goal ? "goalActual" : "goalEstimate")}</legend>
          <div className="flex gap-2">
            {(["hours", "minutes"] as const).map((unit, i) => (
              <label key={unit} className="flex items-baseline gap-1 text-xs text-muted">
                <input name={unit} type="number" min={0} max={i ? 59 : 35791394} step={1} placeholder="0"
                  defaultValue={completed === undefined ? "" : i ? completed % 60 : Math.floor(completed / 60)}
                  className="h-10 w-14 px-2 tabular-nums" />{t(unit)}
              </label>
            ))}
          </div>
        </fieldset>
        {!goal && <label className="w-38 text-muted">{t("goalDeadline")}<input type="date" name="deadline" className="h-10 px-2 text-sm" /></label>}
        {changed ? (
          <button key="review" type="button" className="h-10 bg-amber-50 px-3 text-sm text-amber-900" onClick={() => setVersion(goal.version)}>
            {t("goalReview")}
          </button>
        ) : (
          <button className="primary h-10 gap-1.5 px-3 text-sm font-semibold">
            {goal ? <Check size={16} /> : <Plus size={16} />}{t(goal ? "save" : "goalCreate")}
          </button>
        )}
        {goal && <button type="button" className="h-10 px-2 text-sm text-muted" onClick={close}>{t("cancel")}</button>}
      </fieldset>
      {changed && <p role="alert" className="mt-2">{t("goalConflict")}</p>}
      {invalid && <p role="alert" className="mt-2">{t("goalInvalid")}</p>}
    </form>
  );
}
