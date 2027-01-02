import { ArrowRight } from "lucide-react";
import { useText } from "@/lib/i18n";
import motion from "../shared/motion.module.css";

export function ChangesPreview({ rows }: { rows: (string | null)[][] }) {
  const { t } = useText();

  if (!rows.length) {
    return null;
  }

  return (
    <section aria-label={t("changes")} className={`${motion.preview} grid gap-2 border-t border-slate-100 pt-4 text-[13px] tabular-nums`}>
      <h3 className="mb-1 flex items-center gap-2 font-semibold">
        {t("changes")} <span className="rounded-md bg-blue-50 px-1.5 text-xs leading-5 text-blue-600">{rows.length}</span>
      </h3>
      {rows.map(([label, from, to, stepId]) => (
        <div key={stepId ?? label} className="grid grid-cols-[4.5rem_1fr_2rem_1fr] items-center gap-2 whitespace-pre-wrap text-slate-500 wrap-anywhere">
          <span>{label}</span>
          <span>{from ?? t("unknown")}</span>
          <ArrowRight className="justify-self-center text-slate-400" size={14} aria-hidden />
          <strong className="font-medium text-[#3065dd]">{to ?? t("unknown")}</strong>
        </div>
      ))}
    </section>
  );
}
