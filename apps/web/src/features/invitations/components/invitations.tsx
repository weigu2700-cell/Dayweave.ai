import { useEffect, useState } from "react";
import type { CreateFamilyInvitationResponse, FamilyInvitationSummary } from "@dayweave/contracts";
import { invitationApi } from "../api/invitations";

type InvitationsProps = {
  token: string;
  familyId: string;
  run: (action: () => Promise<void>) => Promise<void>;
};

export function Invitations({ token, familyId, run }: InvitationsProps) {
  const api = invitationApi(token, familyId);
  const [list, setList] = useState<FamilyInvitationSummary[]>();
  const [created, setCreated] = useState<CreateFamilyInvitationResponse>();

  useEffect(() => {
    if (!created) {
      return;
    }

    const timer = setTimeout(
      () => setCreated(undefined),
      Date.parse(created.expiresAt) - Date.now(),
    );
    return () => clearTimeout(timer);
  }, [created]);

  async function create() {
    const invitation = await api.create();
    setCreated(invitation);
    setList(undefined);
  }

  function revoke(id: string) {
    if (!confirm(`确定撤销邀请 ${id.slice(0, 8)}？撤销后将无法使用。`)) {
      return;
    }

    void run(async () => {
      await api.revoke(id);
      setList((items) => items?.filter((item) => item.invitationId !== id));
    });
  }

  return (
    <section className="panel grid gap-4">
      <h2>邀请家人</h2>
      {created ? (
        <InvitationCode created={created} close={() => setCreated(undefined)} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <button className="primary" onClick={() => run(create)}>
            创建邀请
          </button>
          <button onClick={() => run(async () => setList(await api.list()))}>
            {list ? "刷新邀请" : "查看有效邀请"}
          </button>
        </div>
      )}
      {list?.length === 0 && <p role="status">暂无有效邀请</p>}
      {list?.map(({ invitationId, expiresAt }) => (
        <div className="flex flex-wrap items-center justify-between gap-2" key={invitationId}>
          <div>
            <strong>邀请 {invitationId.slice(0, 8)}</strong>
            <p className="text-sm text-slate-600">
              {new Date(expiresAt).toLocaleString("zh-CN")} 到期
            </p>
          </div>
          <button className="danger" onClick={() => revoke(invitationId)}>
            撤销邀请
          </button>
        </div>
      ))}
    </section>
  );
}

function InvitationCode({
  created,
  close,
}: {
  created: CreateFamilyInvitationResponse;
  close: () => void;
}) {
  const [copyStatus, setCopyStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(created.token);
      setCopyStatus("已复制，请仅发送给受邀人。");
    } catch {
      setCopyStatus("无法复制，请手动选择邀请码。");
    }
  }

  return (
    <div className="grid gap-3">
      <p className="text-sm">
        邀请 {created.invitationId.slice(0, 8)} · 24 小时内有效。邀请码仅显示一次，请先复制再离开。
      </p>
      <code className="select-all break-all rounded-xl bg-teal-50 p-3">{created.token}</code>
      <div className="flex gap-2">
        <button className="primary" onClick={copy}>
          复制邀请码
        </button>
        <button onClick={close}>关闭</button>
      </div>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </div>
  );
}
