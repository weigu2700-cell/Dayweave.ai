import { useState } from "react";
import type { FamilyMemberSummary, FamilySummary } from "@dayweave/contracts";
import { memberApi } from "../api/members";
import { permissions } from "../permissions";

type MemberProps = {
  token: string;
  family: FamilySummary;
  members: FamilyMemberSummary[];
  run: (action: () => Promise<void>) => Promise<void>;
  refresh: (id?: string, completed?: string) => Promise<void>;
};

export function Members({ token, family, members, run, refresh }: MemberProps) {
  const api = memberApi(token, family);
  const [editing, setEditing] = useState<FamilyMemberSummary | null>(null);

  function label(member: FamilyMemberSummary) {
    const duplicate = members.some(
      (item) => item.memberId !== member.memberId && item.displayName === member.displayName,
    );
    return duplicate ? `${member.displayName} · ${member.memberId.slice(0, 8)}` : member.displayName;
  }

  function remove(member: FamilyMemberSummary) {
    if (!confirm(`确定将「${label(member)}」移出「${family.name}」？`)) {
      return;
    }

    void run(async () => {
      await api.remove(member.memberId);

      if (editing?.memberId === member.memberId) {
        setEditing(null);
      }

      await refresh(family.familyId, "成员已移除");
    });
  }

  function leave() {
    if (!confirm(`确定退出「${family.name}」？重新加入需要新的邀请。`)) {
      return;
    }

    void run(async () => {
      await api.leave();
      await refresh(undefined, "已退出家庭");
    });
  }

  return (
    <section className="panel">
      <h2>家庭成员 · {members.length}</h2>
      <ul className="my-4 divide-y divide-slate-100">
        {members.map((member) => {
          const allowed = permissions(family, member);
          return (
            <li key={member.memberId} className="flex flex-wrap items-center gap-2 py-3">
              <div className="mr-auto min-w-0 break-all">
                <strong>
                  {label(member)}
                  {allowed.self && "（我）"}
                </strong>
                <p className="text-sm text-slate-600">
                  {!member.hasAccount
                    ? "无账号成员"
                    : member.role === "owner"
                      ? "所有者"
                      : "普通成员"}
                </p>
              </div>
              {allowed.rename && <button onClick={() => setEditing(member)}>改称呼</button>}
              {allowed.remove && (
                <button className="danger" onClick={() => remove(member)}>
                  移除
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {(editing || family.role === "owner") && (
        <form
          key={editing?.memberId ?? "add"}
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const input = new FormData(event.currentTarget).get("displayName");

            if (typeof input !== "string") {
              return;
            }

            void run(async () => {
              if (editing) {
                await api.rename(editing.memberId, input);
              } else {
                await api.add(input);
              }

              setEditing(null);
              await refresh(family.familyId, editing ? "称呼已更新" : "成员已添加");
            });
          }}
        >
          <label className="min-w-0 flex-1 basis-40 break-all">
            {editing ? `修改「${label(editing)}」的称呼` : "添加无账号成员"}
            <input
              name="displayName"
              defaultValue={editing?.displayName}
              required
              placeholder="家庭称呼"
            />
          </label>
          <button className="primary">{editing ? "保存" : "添加成员"}</button>
          {editing && (
            <button type="button" onClick={() => setEditing(null)}>
              取消
            </button>
          )}
        </form>
      )}
      {family.role === "member" && (
        <button className="danger mt-4" onClick={leave}>
          退出家庭
        </button>
      )}
    </section>
  );
}
