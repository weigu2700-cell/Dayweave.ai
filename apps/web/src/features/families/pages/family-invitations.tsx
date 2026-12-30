"use client";

import { Invitations } from "@/features/invitations/components/invitations";
import { Workspace } from "../workspace/workspace";

export function FamilyInvitations() {
  return (
    <Workspace>
      {({ family, token, run }) =>
        family.role === "owner" ? (
          <Invitations familyId={family.familyId} token={token} run={run} />
        ) : (
          <p role="alert">只有家庭所有者可以管理邀请。</p>
        )
      }
    </Workspace>
  );
}
