import { OpeningWorkspace, useText } from "@/lib/i18n";
import type { FamilyMemberSummary, FamilySummary } from "@dayweave/contracts";
import { Link } from "@platform/navigation";
import { redirect, useParams } from "@platform/navigation";
import { routes } from "@/config/routes";
import { useRequiredSession } from "@/features/auth/session/SessionProvider";
import { useWorkspace } from "../../hooks/useWorkspace";
import { FamilyMenu } from "./FamilyMenu";
import { WorkspaceControls } from "./WorkspaceControls";
import { FamilyBanner } from "./FamilyBanner";
import { createFamilyLabel } from "../../utils/familyLabels";

export type FamilyPanel = {
  busy: boolean;
  title: string;
  renderControls: (inDialog?: boolean) => React.ReactNode;
  token: string;
  family: FamilySummary;
  members: FamilyMemberSummary[];
} & Pick<ReturnType<typeof useWorkspace>, "run" | "refresh">;

type WorkspaceProps = {
  withMembers?: boolean;
  desk?: boolean;
  children: (props: FamilyPanel) => React.ReactNode;
};

export function Workspace({ withMembers = false, children, desk }: WorkspaceProps) {
  const { t } = useText();
  const params = useParams<{ familyId?: string }>();
  const familyId = params.familyId?.toLowerCase();
  const session = useRequiredSession();
  const { token, onExpired } = session;
  const workspace = useWorkspace(token, onExpired, familyId, withMembers);
  const { data, current, busy, error, run, refresh } = workspace;
  const label = createFamilyLabel(data?.list ?? [], t("number"));

  const renderControls = (inDialog = false) => (
    <WorkspaceControls
      token={token}
      familyId={familyId}
      workspace={workspace}
      label={label}
      showMenu={desk}
      inDialog={inDialog}
    />
  );

  const panel = current && data && children({
    busy, token, family: current, members: data.members, run, refresh, title: label(current), renderControls,
  });

  const notice = error && (
    <p role="alert" className="rounded-xl bg-rose-50 p-4">
      {error} {familyId && <Link className="underline" href={routes.families}>{t("backFamilies")}</Link>}
    </p>
  );

  if (desk && !data && !error) {
    return <OpeningWorkspace />;
  }

  if (desk && data && !data.list.length) {
    redirect(routes.personal);
  }

  if (desk && panel) {
    return <>{notice}{panel}</>;
  }

  return (
    <fieldset disabled={busy} className="min-w-0">
      {notice}
      {data && <FamilyBanner family={data.current} title={current ? label(current) : t("noFamilies")} />}
      <div
        className={current
          ? "mt-5 grid items-start gap-5 md:mt-8 md:grid-cols-[14rem_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-x-10"
          : "mx-auto mt-5 max-w-xl"}
      >
        {current && <FamilyMenu family={current} />}
        {current && data && (
          <div className="min-w-0 md:col-start-2 md:row-span-2 md:row-start-1">
            {panel}
          </div>
        )}
        <div className={current ? "min-w-0 border-t border-line pt-3" : "min-w-0"}>
          {renderControls()}
        </div>
      </div>
    </fieldset>
  );
}
