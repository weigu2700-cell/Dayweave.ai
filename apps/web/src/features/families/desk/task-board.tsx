import { createMemberLabel } from "@dayweave/ui";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { Desk } from "./desk";
import { useLocalDay } from "../hooks/use-local-day";
import { useTaskBoard } from "../hooks/use-task-board";
import type { FamilyPanel } from "../workspace/workspace";

export function TaskBoard({ family, token, members, run, busy, title, renderControls }: FamilyPanel) {
  const session = useRequiredSession();
  const today = useLocalDay();
  const { tasks, failed, load, actions, undo } = useTaskBoard(token, family.familyId, members, run);

  if (failed) {
    return (
      <div className="mx-auto grid max-w-lg gap-4 p-6">
        <h1>{title}</h1>
        <button disabled={busy} onClick={load}>{busy ? "读取中…" : "重新加载记事"}</button>
        {renderControls()}
      </div>
    );
  }

  const label = createMemberLabel(members);
  const people = members.map((member) => ({ id: member.memberId, name: label(member) }));
  people.sort((a, b) => Number(b.id === family.memberId) - Number(a.id === family.memberId));

  const byId = new Map(people.map((p) => [p.id, p]));
  const items = tasks?.map((task) => ({
    ...task,
    person: task.assigneeId ? byId.get(task.assigneeId) ?? { id: task.assigneeId, name: "成员待刷新" } : undefined,
  }));

  return (
    <Desk
      {...actions}
      title={title}
      people={people}
      items={items ?? []}
      busy={!tasks || busy || session.busy}
      today={today}
      logout={session.logout}
      controls={renderControls(true)}
      undo={undo && (
        <div className="flex items-center gap-3 rounded-lg border border-blue-100 bg-white px-3 py-2 text-sm shadow-md">
          <span className="max-w-52 truncate">已修改「{undo.title}」</span>
          {undo.error ? <span role="alert">{undo.error}</span> : (
            <button disabled={busy} className="text-blue-600" onClick={undo.revert}>撤销修改</button>
          )}
          <button aria-label="关闭撤销提示" disabled={busy} onClick={undo.dismiss}>×</button>
        </div>
      )}
    />
  );
}
