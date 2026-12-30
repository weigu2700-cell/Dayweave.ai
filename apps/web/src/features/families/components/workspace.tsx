"use client";

import { useRequiredSession } from "@/features/auth/session/session-provider";
import { Invitations } from "@/features/invitations/components/invitations";
import { JoinFamily } from "@/features/invitations/components/join-family";
import { Members } from "@/features/members/components/members";
import { createFamily } from "../api/families";
import { useWorkspace } from "../hooks/use-workspace";
import { roleLabel } from "../role-label";

export function Workspace() {
  const { token, onExpired } = useRequiredSession();
  const { data, current, busy, error, run, refresh } = useWorkspace(token, onExpired);

  return (
    <fieldset disabled={busy} className="min-w-0">
      <div className="mb-4 flex items-center justify-between">
        <h1>我的家庭</h1>
        <button onClick={() => run(() => refresh(current?.familyId))}>
          {busy ? "同步中…" : "刷新列表"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mb-4">
          {error}
        </p>
      )}
      <div className="grid items-start gap-5 md:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="grid min-w-0 gap-5">
          {!!data?.list.length && (
            <nav aria-label="切换家庭" className="panel grid gap-2">
              {data.list.map((family) => (
                <button
                  key={family.familyId}
                  aria-pressed={family.familyId === current?.familyId}
                  className="grid gap-1 py-3 text-left break-all aria-pressed:bg-teal-800 aria-pressed:text-white"
                  onClick={() => run(() => refresh(family.familyId))}
                >
                  {family.name}
                  {data.list.some(
                    (item) => item.name === family.name && item.familyId !== family.familyId,
                  ) && <span className="text-xs">编号 {family.familyId.slice(0, 8)}</span>}
                  <span className="text-xs font-normal">
                    {family.displayName} · {roleLabel(family)}
                  </span>
                </button>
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
              <Members
                key={current.memberId}
                token={token}
                family={current}
                members={data.members}
                run={run}
                refresh={refresh}
              />
            )}
            {current?.role === "owner" && (
              <Invitations
                key={`invitations-${current.memberId}`}
                token={token}
                familyId={current.familyId}
                run={run}
              />
            )}
          </section>
        )}
      </div>
    </fieldset>
  );
}
