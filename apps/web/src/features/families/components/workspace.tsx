import type { FamilyMemberSummary, FamilySummary } from "@dayweave/contracts";
import Link from "next/link";
import { useParams } from "next/navigation";
import { routes } from "@/config/routes";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { JoinFamily } from "@/features/invitations/components/join-family";
import { CreateFamilyForm } from "./create-family-form";
import { useWorkspace } from "../hooks/use-workspace";
import { FamilyBanner } from "./family-banner";
import { FamilyMenu } from "./family-menu";
import { FamilyList } from "./family-list";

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
  const params = useParams<{ familyId?: string }>();
  const familyId = params.familyId?.toLowerCase();
  const { token, onExpired } = useRequiredSession();
  const { data, current, busy, error, run, refresh } = useWorkspace(
    token,
    onExpired,
    familyId,
    withMembers,
  );

  const nameCounts = new Map<string, number>();

  for (const family of data?.list ?? []) {
    nameCounts.set(family.name, (nameCounts.get(family.name) ?? 0) + 1);
  }

  function label(family: FamilySummary) {
    return (nameCounts.get(family.name) ?? 0) > 1
      ? `${family.name} · 编号 ${family.familyId.slice(0, 8)}`
      : family.name;
  }

  const switcher = (
    <section className="grid min-w-0 gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2>{current ? "我的家庭" : "开始使用"}</h2>
        <button
          className="bg-transparent px-2"
          onClick={() => run(() => refresh(familyId))}
        >
          {busy ? "同步中…" : "刷新列表"}
        </button>
      </div>
      {current && data && <FamilyList families={data.list} selected={current.familyId} label={label} />}
    </section>
  );

  const renderControls = (inDialog = false) => (
    <fieldset disabled={busy} className="min-w-0">
      {inDialog && error && <p role="alert">{error}</p>}
      {desk && current && <FamilyMenu family={current} />}
      {switcher}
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
  const panel = current && data && children({
    busy, token, family: current, members: data.members, run, refresh, title: label(current), renderControls,
  });

  const notice = error && (
    <p role="alert" className="rounded-xl bg-rose-50 p-4">
      {error} {familyId && <Link className="underline" href={routes.families}>返回我的家庭</Link>}
    </p>
  );

  if (desk && panel) {
    return <>{notice}{panel}</>;
  }

  return (
    <fieldset disabled={busy} className="min-w-0">
      {notice}
      {data && <FamilyBanner family={data.current} title={current ? label(current) : "还没有家庭"} />}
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
