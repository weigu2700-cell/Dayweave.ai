import { useText } from "@/lib/i18n/language";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import type { FamilyInvitationSummary } from "@dayweave/contracts";
import { ConfirmAction } from "@dayweave/ui/web/confirm-action";

type InvitationListProps = {
  items: FamilyInvitationSummary[];
  revoke: (id: string) => void;
};

export function InvitationList({ items, revoke }: InvitationListProps) {
  const { t, locale } = useText();
  // 仅为摘要列表添加动效。撤销后立即移除操作，明文邀请码留在列表外。
  const [list] = useAutoAnimate<HTMLUListElement>({ duration: 160, animations: { remove: false } });

  return (
    <section className="panel py-1">
      <h3 className="border-b border-line py-4 font-semibold">
        {t("activeInvites")} <span className="ml-1 text-sm text-muted">{items.length}</span>
      </h3>
      {!items.length && <p role="status" className="py-6 text-center">{t("noInvites")}</p>}
      <ul ref={list} className="divide-y divide-line">
        {items.map(({ invitationId, expiresAt }) => {
          const number = invitationId.slice(0, 8);

          return (
            <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={invitationId}>
              <div className="text-sm">
                <strong>{t("invite")} {number}</strong>
                <p className="mt-1 text-xs text-muted">
                  <time dateTime={expiresAt}>{t("expires", { date: new Date(expiresAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short", hour12: false }) })}</time>
                </p>
              </div>
              <ConfirmAction
                label={t("revoke")}
                title={t("revokeTitle")}
                description={t("revokePrompt", { id: number })}
                cancelLabel={t("cancel")}
                confirmLabel={t("confirmRevoke")}
                onConfirm={() => revoke(invitationId)}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
