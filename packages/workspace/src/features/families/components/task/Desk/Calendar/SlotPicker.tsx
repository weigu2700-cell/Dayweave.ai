import { Clock3, X } from "lucide-react";
import { useText } from "@/lib/i18n";
import { clock } from "./layout";
import { durations, type useSlotSearch } from "./useSlotSearch";

type Props = { search: ReturnType<typeof useSlotSearch>; disabled: boolean };

export function SlotPicker({ search, disabled }: Props) {
  const { t } = useText();
  const { duration, preview, longest, find, fill, close } = search;
  const gap = duration - longest;
  return (
    <div className="mx-5 mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("slotLength")} className="flex flex-wrap items-center gap-1">
          <Clock3 size={16} className="mr-1 text-muted" aria-hidden />
          {durations.map((value) => (
            <button key={value} aria-pressed={duration === value} disabled={disabled}
              className="rounded-lg px-2.5 py-1.5 text-xs tabular-nums text-slate-600 aria-pressed:bg-indigo-100 aria-pressed:text-indigo-800"
              onClick={() => find(value)}>
              {t("slotMinutes", { count: value })}
            </button>
          ))}
        </div>
        <button aria-label={t("close")} onClick={close} className="ml-auto size-8 text-muted"><X size={16} /></button>
      </div>
      <div role="status" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        {preview !== undefined ? (
          <button disabled={disabled} onClick={fill} className="bg-indigo-600 px-3 py-1.5 text-sm text-white tabular-nums">
            {clock(preview)}–{clock(preview + duration)} · {t("slotDraft")}
          </button>
        ) : (
          <span className="text-sm font-medium text-amber-800">
            {gap <= 0 ? t("expiredSlot") : t("slotGap", { longest, gap })}
          </span>
        )}
        <span className="text-xs leading-5 text-muted">{t("visibleSlot")}</span>
      </div>
    </div>
  );
}
