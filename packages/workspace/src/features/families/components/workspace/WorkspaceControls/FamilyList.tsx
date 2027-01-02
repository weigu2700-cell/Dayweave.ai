import { useText } from "@/lib/i18n";
import type { FamilySummary } from "@dayweave/contracts";
import { Link } from "@platform/navigation";
import { routes } from "@/config/routes";

type FamilyListProps = {
  families: FamilySummary[];
  selected: string;
  label: (family: FamilySummary) => string;
};

export function FamilyList({ families, selected, label }: FamilyListProps) {
  const { t } = useText();
  return (
    <nav aria-label={t("switchFamily")} className="grid gap-1">
      {families.map((family) => (
        <Link
          key={family.familyId}
          href={routes.family(family.familyId)}
          aria-current={family.familyId === selected || undefined}
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm wrap-anywhere hover:bg-mint aria-[current=true]:bg-mint"
        >
          <div>
            <strong>{label(family)}</strong>
            <p className="mt-1 text-xs text-muted">
              {family.displayName} · {t(family.role)}
            </p>
          </div>
          {family.familyId === selected && <span className="text-xs font-medium text-pine">{t("current")}</span>}
        </Link>
      ))}
    </nav>
  );
}
