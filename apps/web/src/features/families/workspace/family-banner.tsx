import { useText } from "@/lib/i18n/language";
import type { FamilySummary } from "@dayweave/contracts";
import styles from "./family-banner.module.css";

export function FamilyBanner({ family, title }: { family: FamilySummary | null; title: string }) {
  const { t } = useText();
  return (
    <header className="relative grid min-h-36 items-center overflow-hidden rounded-[1.3rem] bg-[#11263e] p-5 text-white md:min-h-48 md:px-11">
      <div aria-hidden="true" className={styles.sunset} />
      <div className="relative max-w-[53%] wrap-anywhere md:max-w-1/2">
        <p className="mb-3 text-xs font-semibold tracking-widest text-teal-100">{t("myFamilies")}</p>
        <h1 className="font-display text-2xl md:text-4xl">{title}</h1>
        <p className="mt-2 text-sm">
          {family ? `${family.displayName} · ${t(family.role)}` : t("createOrJoin")}
        </p>
      </div>
    </header>
  );
}
