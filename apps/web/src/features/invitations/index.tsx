import type { Message } from "@/lib/i18n/messages";
import { useText } from "@/lib/i18n/language";
import { useEffect, useState } from "react";
import type { CreateFamilyInvitationResponse, FamilyInvitationSummary } from "@dayweave/contracts";
import { InvitationList } from "./components/InvitationList";
import { invitationApi } from "./api/invitations";

type InvitationsProps = {
  token: string;
  familyId: string;
  run: (action: () => Promise<void>) => Promise<void>;
};

export function Invitations({ token, familyId, run }: InvitationsProps) {
  const { t } = useText();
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
      <h2 className="flex min-h-11 items-center text-xl">{t("inviteFamily")}</h2>
      {created ? (
        <InvitationCode created={created} close={() => setCreated(undefined)} />
      ) : (
        <div className="panel">
          <h3 className="font-semibold">{t("singleUse")}</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {t("inviteHint")}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="primary" onClick={() => run(create)}>
              {t("createInvite")}
            </button>
            <button onClick={() => run(async () => setList(await api.list()))}>
              {list ? t("refreshInvites") : t("viewInvites")}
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
  const { t } = useText();
  const [copyStatus, setCopyStatus] = useState<Message | "">("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(created.token);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("copyFailed");
    }
  }

  return (
    <div className="panel grid gap-4">
      <p className="text-sm">
        {t("inviteNotice", { id: created.invitationId.slice(0, 8) })}
      </p>
      <code className="select-all break-all rounded-xl bg-mint p-4 font-mono text-pine">{created.token}</code>
      <div className="flex flex-wrap gap-2">
        <button className="primary" onClick={copy}>
          {t("copyCode")}
        </button>
        <button onClick={close}>{t("close")}</button>
      </div>
      {copyStatus && <p role="status">{t(copyStatus)}</p>}
    </div>
  );
}
