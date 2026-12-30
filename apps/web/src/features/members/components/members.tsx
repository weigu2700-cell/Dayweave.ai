import { useState } from "react";
import type { FamilyMemberSummary, FamilySummary } from "@dayweave/contracts";
import { ConfirmAction } from "@dayweave/ui/web/confirm-action";
import { memberApi } from "../api/members";
import { permissions } from "../permissions";

const avatarColors = [
  "bg-mint text-pine",
  "bg-orange-100 text-orange-900",
  "bg-indigo-100 text-indigo-900",
  "bg-amber-100 text-amber-900",
];

type MemberProps = {
  token: string;
  family: FamilySummary;
  members: FamilyMemberSummary[];
  run: (action: () => Promise<void>) => Promise<void>;
  refresh: (id?: string, completed?: string) => Promise<void>;
};

export function Members({ token, family, members, run, refresh }: MemberProps) {
  const api = memberApi(token, family);
  const [form, setForm] = useState<FamilyMemberSummary | "add" | null>(null);
  const editing = form === "add" ? null : form;

  const counts = new Map<string, number>();

  for (const { displayName } of members) {
    counts.set(displayName, (counts.get(displayName) ?? 0) + 1);
  }

  function label({ displayName, memberId }: FamilyMemberSummary) {
    return (counts.get(displayName) ?? 0) > 1 ? `${displayName} · ${memberId.slice(0, 8)}` : displayName;
  }

  function remove(member: FamilyMemberSummary) {
    void run(async () => {
      await api.remove(member.memberId);

      if (editing?.memberId === member.memberId) {
        setForm(null);
      }

      await refresh(family.familyId, "成员已移除");
    });
  }

  function leave() {
    void run(async () => {
      await api.leave();
      await refresh(undefined, "已退出家庭");
    });
  }

  return (
    <section className="grid min-w-0 gap-4">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl">
          家庭成员 <span className="ml-1 text-base text-muted">{members.length}</span>
        </h2>
        {family.role === "owner" && !form && (
          <button className="primary" onClick={() => setForm("add")}>
            <span aria-hidden="true">＋ </span>添加成员
          </button>
        )}
      </div>
      <ul className="panel divide-y divide-line px-3 py-0 sm:px-6">
        {members.map((member) => {
          const allowed = permissions(family, member);
          const color = avatarColors[member.memberId.charCodeAt(0) % avatarColors.length];
          const role = member.role === "owner" ? "所有者" : "普通成员";

          return (
            <li key={member.memberId} className="flex flex-wrap items-center gap-1 py-3">
              <span
                aria-hidden="true"
                className={`mr-2 grid size-9 place-items-center rounded-full font-semibold ${color}`}
              >
                {Array.from(member.displayName)[0]}
              </span>
              <div className="mr-auto min-w-0 flex-1 basis-16 wrap-anywhere">
                <strong>
                  {label(member)}
                  {allowed.self && "（我）"}
                </strong>
                <p className="mt-0.5 text-xs text-muted">
                  {member.hasAccount ? role : "无账号成员"}
                </p>
              </div>
              {allowed.rename && (
                <button className="bg-transparent px-2" onClick={() => setForm(member)}>
                  改称呼
                </button>
              )}
              {allowed.remove && (
                <ConfirmAction
                  label="移除"
                  title="移除成员？"
                  description={`确定将「${label(member)}」移出「${family.name}」？`}
                  confirmLabel="确认移除"
                  onConfirm={() => remove(member)}
                />
              )}
            </li>
          );
        })}
      </ul>
      {form && (
        <form
          key={editing?.memberId ?? "add"}
          className="panel flex flex-wrap items-end gap-2"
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

              setForm(null);
              await refresh(family.familyId, editing ? "称呼已更新" : "成员已添加");
            });
          }}
        >
          <label className="min-w-0 flex-1 basis-40 break-all">
            {editing ? `修改「${label(editing)}」的称呼` : "添加无账号成员"}
            <input
              autoFocus
              name="displayName"
              defaultValue={editing?.displayName}
              required
              placeholder="家庭称呼"
            />
          </label>
          <button className="primary">{editing ? "保存" : "添加成员"}</button>
          <button type="button" onClick={() => setForm(null)}>
            取消
          </button>
        </form>
      )}
      <p className="text-sm leading-relaxed text-muted">已关联账号的家人可以自行修改称呼。</p>
      {family.role === "member" && (
        <div className="justify-self-start">
          <ConfirmAction
            label="退出家庭"
            title="退出家庭？"
            description={`确定退出「${family.name}」？重新加入需要新的邀请。`}
            confirmLabel="确认退出"
            onConfirm={leave}
          />
        </div>
      )}
    </section>
  );
}
