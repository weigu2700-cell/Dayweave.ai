import { useText } from "@/lib/i18n/language";

export function Completion({ done, total }: { done: number; total: number }) {
  const { t } = useText();

  return (
    <span className="ml-auto flex shrink-0 items-center gap-2 self-center text-[13px] text-slate-500 tabular-nums">
      <i aria-hidden className="size-4 rounded-full p-[3px]" style={{ background: `conic-gradient(var(--color-desk-blue) ${total ? done / total : 0}turn,#e6eaf0 0)` }}>
        <i className="block size-full rounded-full bg-white" />
      </i>
      {done} / {total} {t("done")}
    </span>
  );
}
