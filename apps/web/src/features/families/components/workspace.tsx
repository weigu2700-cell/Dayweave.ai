import type { FamilyMemberSummary, FamilySummary } from "@dayweave/contracts";
import Link from "next/link";
import { useParams } from "next/navigation";
import { routes } from "@/config/routes";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { JoinFamily } from "@/features/invitations/components/join-family";
import { createFamily } from "../api/families";
import { useWorkspace } from "../hooks/use-workspace";
import { roleLabel } from "../role-label";

type FamilyPanel = {
  token: string;
  family: FamilySummary;
  members: FamilyMemberSummary[];
} & Pick<ReturnType<typeof useWorkspace>, "run" | "refresh">;

type WorkspaceProps = {
  withMembers?: boolean;
  children?: (props: FamilyPanel) => React.ReactNode;
};

export function Workspace({ withMembers = false, children }: WorkspaceProps) {
  const params = useParams<{ familyId?: string }>();
  const familyId = params.familyId?.toLowerCase();
  const { token, onExpired } = useRequiredSession();
  const { data, current, busy, error, run, refresh } = useWorkspace(
    token,
    onExpired,
    familyId,
    withMembers,
  );

  return (
    <fieldset disabled={busy} className="min-w-0">
      <div className="mb-4 flex items-center justify-between">
        <h1>我的家庭</h1>
        <button onClick={() => run(() => refresh(familyId))}>
          {busy ? "同步中…" : "刷新列表"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mb-4">
          {error} {familyId && <Link href={routes.families}>返回我的家庭</Link>}
        </p>
      )}
      <div className="grid items-start gap-5 md:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="grid min-w-0 gap-5">
          {!!data?.list.length && (
            <nav aria-label="切换家庭" className="panel grid gap-2">
              {data.list.map((family) => (
                <Link
                  key={family.familyId}
                  href={routes.family(family.familyId)}
                  aria-current={family.familyId === current?.familyId ? "true" : undefined}
                  className="grid gap-1 rounded-xl px-4 py-3 break-all aria-[current]:bg-teal-800 aria-[current]:text-white"
                >
                  {family.name}
                  {data.list.some(
                    (item) => item.name === family.name && item.familyId !== family.familyId,
                  ) && <span className="text-xs">编号 {family.familyId.slice(0, 8)}</span>}
                  <span className="text-xs font-normal">
                    {family.displayName} · {roleLabel(family)}
                  </span>
                </Link>
              ))}
            </nav>
          )}
          <details className="panel" open={data?.list.length === 0}>
            <summary>创建新家庭</summary>
            <form
              className="mt-4 grid gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                void run(async () => {
                  const id = await createFamily(token, new FormData(form));
                  form.reset();
                  form.closest("details")?.removeAttribute("open");
                  await refresh(id, "家庭已创建");
                });
              }}
            >
              <label>
                家庭名称
                <input name="name" placeholder="例如，周末小屋" required />
              </label>
              <label>
                我的称呼
                <input name="displayName" placeholder="家人怎么称呼你" required />
              </label>
              <button className="primary">创建家庭</button>
            </form>
          </details>
          <JoinFamily
            key={current?.memberId ?? "empty"}
            token={token}
            run={run}
            refresh={refresh}
          />
        </aside>
        {data && (
          <section className="grid min-w-0 gap-5">
            <div className="relative overflow-hidden rounded-2xl bg-[#10233b] p-7 text-white">
              <div aria-hidden="true" className="scenery" />
              <div className="relative max-w-[70%] break-all">
                <p className="mb-4 text-xs font-semibold tracking-widest text-teal-200">家庭空间</p>
                <h2 className="text-2xl">{current?.name ?? "还没有家庭"}</h2>
                <p className="mt-2 text-sm">
                  {current
                    ? `${current.displayName} · ${roleLabel(current)}`
                    : "创建家庭，或用邀请码加入。"}
                </p>
              </div>
            </div>
            {current && (
              <nav className="panel flex flex-wrap gap-5 text-teal-800" aria-label="家庭管理">
                <Link href={routes.family(current.familyId)}>家庭概览</Link>
                <Link href={routes.members(current.familyId)}>家庭成员</Link>
                {current.role === "owner" && (
                  <Link href={routes.invitations(current.familyId)}>邀请管理</Link>
                )}
              </nav>
            )}
            {current && children?.({ token, family: current, members: data.members, run, refresh })}
          </section>
        )}
      </div>
    </fieldset>
  );
}
