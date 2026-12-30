import { useEffect, useEffectEvent, useState } from "react";
import { ZodError } from "zod";
import { Invitations } from "./invitations";
import { JoinFamily } from "./join-family";
import { Members } from "./members";
import { ApiError } from "./api";
import { createFamily, overview, roleLabel } from "./family-api";

type WorkspaceProps = { token: string; onExpired: () => void };
type Overview = Awaited<ReturnType<typeof overview>>;

export function Workspace({ token, onExpired }: WorkspaceProps) {
  const [data, setData] = useState<Overview>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const current = data?.current;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onExpired();
      else if (cause instanceof ApiError && cause.status === 404) {
        setData(undefined);
        setError("家庭或成员已不可访问，或邀请已失效，请刷新列表。");
      } else if (cause instanceof ApiError && cause.status === 403) {
        setData(undefined);
        setError("当前账号无权操作，请刷新列表核对权限。");
      } else if (cause instanceof ApiError && cause.status === 400) {
        setError("请检查输入内容，名称限 100 字，称呼限 50 字。");
      } else if (cause instanceof ZodError) setError("服务返回的数据异常，请刷新列表核对结果。");
      else setError("操作未确认，请刷新列表核对结果后再试。");
    } finally {
      setBusy(false);
    }
  }

  async function refresh(id?: string, completed?: string) {
    setData(undefined);
    try {
      setData(await overview(token, id));
    } catch (cause) {
      if (!completed || (cause instanceof ApiError && cause.status === 401)) throw cause;
      setError(`${completed}，但未能加载最新数据，请刷新列表。`);
    }
  }

  const loadFailed = useEffectEvent((cause: unknown) => {
    if (cause instanceof ApiError && cause.status === 401) onExpired();
    else setError("无法加载家庭，请刷新列表。");
  });

  useEffect(() => {
    let active = true;
    overview(token)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause) => {
        if (active) loadFailed(cause);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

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
