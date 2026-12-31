"use client";

import { ArrowRight, HousePlus, MailOpen, UsersRound, X } from "lucide-react";
import { Dialog } from "@base-ui/react/dialog";
import { redirect } from "next/navigation";
import { useState } from "react";
import { flushSync } from "react-dom";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { routes } from "@/config/routes";
import { JoinFamily } from "@/features/invitations/components/join-family";
import { useText } from "@/lib/i18n/language";
import { useWorkspace } from "../../hooks/use-workspace";
import { CreateFamilyForm } from "./create-family-form";

export function FamilyEntry() {
  const { t } = useText();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" title={t("family")} aria-label={t("family")}
        aria-haspopup="dialog" onClick={() => setOpen(true)}><UsersRound size={16} aria-hidden />{t("family")}</button>
      {open && <FamilyStart close={() => setOpen(false)} />}
    </>
  );
}

function FamilyStart({ close }: { close: () => void }) {
  const { token, onExpired } = useRequiredSession();
  const { run, refresh, busy, current, data, error } = useWorkspace(token, onExpired, undefined, false);
  const { t } = useText();
  const [joining, setJoining] = useState(false);

  if (current) {
    redirect(routes.family(current.familyId));
  }

  const Icon = joining ? MailOpen : HousePlus;
  return (
    <Dialog.Root open onOpenChange={(value) => !value && !(busy && data) && close()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-20 bg-ink/25 backdrop-blur-[3px]" />
        <Dialog.Popup className="family-start fixed top-1/2 left-1/2 z-30 max-h-[92dvh] w-[min(92vw,488px)] -translate-1/2 overflow-auto rounded-2xl bg-white shadow-xl">
          <Dialog.Close disabled={busy && !!data} aria-label={t("close")} className="desk-tool absolute top-3 right-3 z-10 bg-white/95"><X size={18} /></Dialog.Close>
          {!data ? (
            <div className="grid gap-4 p-8">
              <Dialog.Title>{t("family")}</Dialog.Title>
              {error ? <><p role="alert">{error}</p><button onClick={() => void run(() => refresh())}>{t("refresh")}</button></> : t("loading")}
            </div>
          ) : (
            <fieldset disabled={busy} className="min-w-0">
              <div className="desk-landscape h-[clamp(100px,17vh,148px)]" />
              <div className="relative px-5 pb-5 sm:px-9 sm:pb-6">
                <div className="-mt-6 mb-4 grid size-12 place-items-center rounded-xl border-4 border-white bg-mint text-pine shadow-sm">
                  <Icon size={23} aria-hidden />
                </div>
                <Dialog.Title className="font-display text-[28px] font-bold">{t(joining ? "joinFamily" : "newFamily")}</Dialog.Title>
                <p className="mt-1 mb-5 text-sm text-muted">{t(joining ? "joinIntro" : "createIntro")}</p>
                {error && <p role="alert">{error}</p>}
                <div hidden={joining}>
                  <CreateFamilyForm empty token={token} run={run} refresh={refresh} />
                </div>
                {joining && <JoinFamily standalone token={token} run={run} refresh={refresh} />}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-1 text-sm text-muted">
                  {t(joining ? "startInstead" : "invitedAlready")}
                  <button type="button" className="flex items-center gap-1 bg-transparent px-1.5 hover:underline"
                    onClick={(event) => {
                      const section = event.currentTarget.closest("fieldset");
                      flushSync(() => setJoining(!joining));
                      section?.querySelector<HTMLInputElement>("input:not([hidden] *)")?.focus();
                    }}>
                    {t(joining ? "newFamily" : "joinFamily")}<ArrowRight aria-hidden size={15} />
                  </button>
                </div>
              </div>
            </fieldset>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
