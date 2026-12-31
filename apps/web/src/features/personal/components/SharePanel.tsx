import { useMemo, useState } from "react";
import { Eye } from "lucide-react";
import { projectPlan, type PlanScope, type PlanSharing, type ShareChange } from "@dayweave/contracts/personal-plans";
import { useText } from "@/lib/i18n/language";
import { audienceKey, fields, labels, recipientLabels, scopeLabel } from "../utils/shareLabels";
import { SharedViewCard } from "./SharedViewCard";

type Props = {
  plan: PlanSharing["plans"][number];
  people: PlanSharing["people"];
  busy: boolean;
  submit: (input: ShareChange) => void;
};

type Person = Props["people"][number];
const control = "m-0 size-4 shrink-0 accent-pine";

export function SharePanel({ plan, people, busy, submit }: Props) {
  const { t } = useText();
  const [selected, setSelected] = useState<string>();
  const names = useMemo(() => recipientLabels(people), [people]);
  const person = people.find((p) => audienceKey(p) === selected);
  const selectedName = person && names.get(person.recipientId);
  const grants = new Map(plan.grants.map((grant) => [grant.recipientId, grant.scope]));

  if (!people.length) {
    return <p className="py-6 text-sm text-muted">{t("shareNoPeople")}</p>;
  }

  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm">
      <strong className="wrap-anywhere" dir="auto">{plan.title}</strong>
      <fieldset className="min-w-0">
        <legend className="mb-2 font-medium">{t("shareRecipient")}</legend>
        <div className="max-h-44 overflow-auto rounded-xl border border-line p-1">
          {people.map((p) => {
            const access = grants.get(p.recipientId);

            return (
              <label key={audienceKey(p)} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-paper has-checked:bg-mint">
                <input type="radio" name="recipient" className={control} checked={p === person}
                  onChange={() => setSelected(audienceKey(p))} />
                <span className="min-w-0 wrap-anywhere">
                  <bdi>{names.get(p.recipientId)}</bdi>
                  {access && (
                    <span className="block text-xs text-pine">
                      {t("shareCurrent")} · {scopeLabel(access, t)}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {person && selectedName && (
        <AccessEditor key={audienceKey(person)} person={person} plan={plan} submit={submit}
          current={grants.get(person.recipientId)} label={selectedName} />
      )}
    </fieldset>
  );
}

type EditorProps = Pick<Props, "plan" | "submit"> & {
  person: Person;
  current: PlanScope | undefined;
  label: string;
};

function AccessEditor({ person, current, label, plan, submit }: EditorProps) {
  const { t } = useText();
  const [mode, setMode] = useState(current?.mode ?? "busy");
  const [details, setDetails] = useState(current?.mode === "details" ? current
    : { mode: "details" as const, title: false, schedule: false, completed: false });
  const scope: PlanScope = mode === "busy" ? { mode } : details;
  const valid = mode === "busy" || fields.some((field) => details[field]);
  const preview = valid && projectPlan(person, plan, scope);
  const unchanged = current?.mode === mode && (current.mode === "busy" || fields.every((f) => current[f] === details[f]));

  function apply(scope: PlanScope | null) {
    const { senderId, recipientId } = person;
    submit({ senderId, recipientId, scope, version: plan.version, planId: plan.planId });
  }

  return (
    <>
      <fieldset className="min-w-0">
        <legend className="sr-only">{t("shareScope")}</legend>
        <div className="flex flex-wrap gap-x-5">
          {(["busy", "details"] as const).map((option) => (
            <label key={option} className="flex min-h-11 cursor-pointer items-center gap-2">
              <input type="radio" name="scope" className={control} checked={mode === option}
                onChange={() => setMode(option)} />
              {t(option === "busy" ? "shareBusyOnly" : "shareFields")}
            </label>
          ))}
        </div>
        {mode === "details" && (
          <div className="flex flex-wrap gap-x-4 rounded-xl bg-paper px-3">
            {fields.map((field) => (
              <label className="flex min-h-11 cursor-pointer items-center gap-2" key={field}>
                <input type="checkbox" className={control} checked={details[field]}
                  onChange={() => setDetails({ ...details, [field]: !details[field] })} />
                {t(labels[field])}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <section aria-label={t("sharePreview")} className="grid min-w-0 gap-2 rounded-2xl bg-mint p-3">
        <h3 className="flex items-center gap-2 font-medium text-pine">
          <Eye size={16} aria-hidden />{t("sharePreview")}
        </h3>
        <div aria-live="polite">
          {preview ? <SharedViewCard item={preview} /> : (
            <p className="leading-relaxed">{t(mode === "busy" ? "shareNeedsTime" : "shareNeedsField")}</p>
          )}
        </div>
        <p className="text-xs leading-relaxed text-pine">{t("shareReadOnly")}</p>
      </section>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="mr-auto min-w-0 font-medium wrap-anywhere"><bdi>{label}</bdi></p>
        {current && (
          <button type="button" className="danger" onClick={() => apply(null)}>{t("shareRevoke")}</button>
        )}
        <button type="button" className="primary" disabled={!preview || unchanged} onClick={() => apply(scope)}>
          {t(current ? "shareUpdate" : "shareConfirm")}
        </button>
      </div>
    </>
  );
}
