import type { FamilySummary } from "@dayweave/contracts";
import { roleLabels } from "@dayweave/ui";
import styles from "./family-banner.module.css";

export function FamilyBanner({ family, title }: { family: FamilySummary | null; title: string }) {
  return (
    <header className="relative grid min-h-36 items-center overflow-hidden rounded-[1.3rem] bg-[#11263e] p-5 text-white md:min-h-48 md:px-11">
      <div aria-hidden="true" className={styles.sunset} />
      <div className="relative max-w-[53%] wrap-anywhere md:max-w-1/2">
        <p className="mb-3 text-xs font-semibold tracking-widest text-teal-100">我的家庭</p>
        <h1 className="font-display text-2xl md:text-4xl">{title}</h1>
        <p className="mt-2 text-sm">
          {family ? `${family.displayName} · ${roleLabels[family.role]}` : "创建或加入家庭"}
        </p>
      </div>
    </header>
  );
}
