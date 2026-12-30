import { useEffect, useState } from "react";
import type { CreateFamilyInvitationResponse, FamilyInvitationSummary } from "@dayweave/contracts";
import { InvitationList } from "./invitation-list";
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
    void run(async () => {
      await api.revoke(id);
      setList((items) => items?.filter((item) => item.invitationId !== id));
    });
  }

  return (
    <section className="grid min-w-0 gap-4">
      <h2 className="flex min-h-11 items-center text-xl">邀请家人</h2>
      {created ? (
        <InvitationCode created={created} close={() => setCreated(undefined)} />
      ) : (
        <div className="panel">
          <h3 className="font-semibold">生成一次性邀请码</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            每个邀请码只显示一次，24 小时内有效。请私下分享给要加入的家人。
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="primary" onClick={() => run(create)}>
              创建邀请
            </button>
            <button onClick={() => run(async () => setList(await api.list()))}>
              {list ? "刷新邀请" : "查看有效邀请"}
            </button>
          </div>
        </div>
      )}
      {list && <InvitationList items={list} revoke={revoke} />}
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
    <div className="panel grid gap-4">
      <p className="text-sm">
        邀请 {created.invitationId.slice(0, 8)} · 24 小时内有效。邀请码仅显示一次，请先复制再离开。
      </p>
      <code className="select-all break-all rounded-xl bg-mint p-4 font-mono text-pine">{created.token}</code>
      <div className="flex flex-wrap gap-2">
        <button className="primary" onClick={copy}>
          复制邀请码
        </button>
        <button onClick={close}>关闭</button>
      </div>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </div>
  );
}
