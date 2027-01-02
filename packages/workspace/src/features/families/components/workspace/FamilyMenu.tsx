import { useText } from "@/lib/i18n";
import type { FamilySummary } from "@dayweave/contracts";
import { Link } from "@platform/navigation";
import { usePathname } from "@platform/navigation";
import { routes } from "@/config/routes";

export function FamilyMenu({ family }: { family: FamilySummary }) {
  const { t } = useText();
  const { familyId } = family;
  const pathname = usePathname().toLowerCase();
  const active =
    pathname === routes.families ? routes.family(familyId) : pathname;
  const pages = [
    {
      label: t("overview"),
      href: routes.family(familyId),
      icon: "M3 10 12 3l9 7v11h-7v-7h-4v7H3Z",
    },
    {
      label: t("members"),
      href: routes.members(familyId),
      icon: "M3 21v-2a6 6 0 0 1 12 0v2M9 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8M16 4a4 4 0 0 1 0 7m1 3q4 1 4 7",
    },
  ];

  if (family.role === "owner") {
    pages.push({
      label: t("invitations"),
      href: routes.invitations(familyId),
      icon: "M2 5h20v14H2ZM2 6l10 8 10-8",
    });
  }

  return (
    <nav aria-label={t("manageFamily")} className="flex gap-1 md:grid">
      {pages.map(({ href, label, icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={active === href ? "page" : undefined}
          className="
            flex min-h-11 flex-1 items-center justify-center gap-3
            rounded-xl text-sm font-semibold hover:bg-black/5
            aria-[current]:bg-mint aria-[current]:text-pine
            md:justify-start md:px-4
          "
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="hidden size-5 fill-none stroke-current stroke-[1.6] md:block"
          >
            <path d={icon} strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
