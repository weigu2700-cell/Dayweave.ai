import { useAutoAnimate } from "@formkit/auto-animate/react";
import type { FamilyInvitationSummary } from "@dayweave/contracts";
import { ConfirmAction } from "@dayweave/ui/web/confirm-action";

type InvitationListProps = {
  items: FamilyInvitationSummary[];
  revoke: (id: string) => void;
};

export function InvitationList({ items, revoke }: InvitationListProps) {
  // 仅为摘要列表添加动效。撤销后立即移除操作，明文邀请码留在列表外。
  const [list] = useAutoAnimate<HTMLUListElement>({ duration: 160, animations: { remove: false } });

  return (
    <section className="panel py-1">
      <h3 className="border-b border-line py-4 font-semibold">
        有效邀请 <span className="ml-1 text-sm text-muted">{items.length}</span>
      </h3>
      {!items.length && <p role="status" className="py-6 text-center">暂无有效邀请</p>}
      <ul ref={list} className="divide-y divide-line">
        {items.map(({ invitationId, expiresAt }) => {
          const number = invitationId.slice(0, 8);

          return (
            <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={invitationId}>
              <div className="text-sm">
                <strong>邀请 {number}</strong>
                <p className="mt-1 text-xs text-muted">
                  <time dateTime={expiresAt}>{new Date(expiresAt).toLocaleString("zh-CN")}</time> 到期
                </p>
              </div>
              <ConfirmAction
                label="撤销邀请"
                title="撤销邀请？"
                description={`确定撤销邀请 ${number}？撤销后将无法使用。`}
                confirmLabel="确认撤销"
                onConfirm={() => revoke(invitationId)}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
