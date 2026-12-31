"use client";

import { useText } from "@/lib/i18n/language";
import { Invitations } from "@/features/invitations/components/invitations";
import { Workspace } from "../components/Workspace";

export function FamilyInvitations() {
  const { t } = useText();
  return (
    <Workspace>
      {({ family, token, run }) =>
        family.role === "owner" ? (
          <Invitations familyId={family.familyId} token={token} run={run} />
        ) : (
          <p role="alert">{t("ownerOnly")}</p>
        )
      }
    </Workspace>
  );
}
