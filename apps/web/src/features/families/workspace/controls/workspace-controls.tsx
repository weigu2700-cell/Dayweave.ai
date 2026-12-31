import Link from "next/link";
import { routes } from "@/config/routes";
import { useText } from "@/lib/i18n/language";
import type { FamilySummary } from "@dayweave/contracts";
import { JoinFamily } from "@/features/invitations/components/join-family";
import type { useWorkspace } from "../../hooks/use-workspace";
import { FamilyMenu } from "../../navigation/family-menu";
import { CreateFamilyForm } from "./create-family-form";
import { FamilyList } from "./family-list";

type ControlsProps = {
  token: string;
  familyId?: string;
  workspace: ReturnType<typeof useWorkspace>;
  label: (family: FamilySummary) => string;
  showMenu?: boolean;
  inDialog: boolean;
};

export function WorkspaceControls({ token, familyId, workspace, label, showMenu, inDialog }: ControlsProps) {
  const { t } = useText();
  const { data, current, busy, error, run, refresh } = workspace;

  return (
    <fieldset disabled={busy} className="min-w-0">
      {inDialog && error && <p role="alert">{error}</p>}
      {showMenu && current && <FamilyMenu family={current} />}
      <section className="grid min-w-0 gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2>{current ? t("myFamilies") : t("getStarted")}</h2>
          <button
            className="bg-transparent px-2"
            onClick={() => run(() => refresh(familyId))}
          >
            {busy ? t("syncing") : t("refresh")}
          </button>
        </div>
        <Link href={routes.personal} className="flex items-center justify-between gap-2 rounded-xl bg-mint px-4 py-3 text-sm text-pine">
          <strong>{t("personalSpace")}</strong>
          <span className="text-xs">{t("onlyMe")}</span>
        </Link>
        {current && data && <FamilyList families={data.list} selected={current.familyId} label={label} />}
      </section>
      <div className="mt-5 grid min-w-0 items-start gap-3">
        <CreateFamilyForm
          token={token}
          empty={data?.list.length === 0}
          run={run}
          refresh={refresh}
        />
        <JoinFamily
          key={current?.memberId ?? "empty"}
          token={token}
          run={run}
          refresh={refresh}
        />
      </div>
    </fieldset>
  );
}
