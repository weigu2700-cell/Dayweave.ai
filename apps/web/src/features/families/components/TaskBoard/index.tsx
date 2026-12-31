import { useText } from "@/lib/i18n/language";
import { createMemberLabel } from "@dayweave/ui";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { Desk } from "./Desk";
import { useLocalDay } from "@/lib/use-local-day";
import { useTaskBoard } from "../../hooks/use-task-board";
import type { FamilyPanel } from "../../workspace/workspace";

export function TaskBoard({ family, token, members: initialMembers, run, busy, title, renderControls }: FamilyPanel) {
  const { t } = useText();
  const session = useRequiredSession();
  const today = useLocalDay();
  const { tasks, members, stale, failed, load, actions, undo } = useTaskBoard(token, family, initialMembers, busy, run);

  if (failed) {
    return (
      <div className="mx-auto grid max-w-lg gap-4 p-6">
        <h1>{title}</h1>
        <button disabled={busy} onClick={load}>{busy ? t("loading") : t("reloadTasks")}</button>
        {renderControls()}
      </div>
    );
  }

  const label = createMemberLabel(members);
  const people = members.map((member) => ({ id: member.memberId, name: label(member), hasAccount: member.hasAccount }));
  people.sort((a, b) => Number(b.id === family.memberId) - Number(a.id === family.memberId));

  const byId = new Map(people.map((p) => [p.id, p]));
  const items = tasks?.map((task) => ({
    ...task,
    recipient: task.handoffTo ? byId.get(task.handoffTo) : undefined,
    person: task.assigneeId ? byId.get(task.assigneeId) ?? { id: task.assigneeId, name: t("staleMember") } : undefined,
  }));

  return (
    <Desk
      {...actions}
      stale={stale}
      title={title}
      people={people}
      items={items ?? []}
      busy={!tasks || busy || session.busy}
      today={today}
      logout={session.logout}
      controls={renderControls(true)}
      undo={undo && (
        <div className="flex items-center gap-3 rounded-lg border border-blue-100 bg-white px-3 py-2 text-sm shadow-md">
          <span className="max-w-52 truncate">
            {typeof undo.label === "number" ? t("weeklyEdited", { count: undo.label }) : t("edited", { title: undo.label })}
          </span>
          {undo.error ? <span role="alert">{t(undo.error)}</span> : (
            <button disabled={busy} className="text-blue-600" onClick={undo.revert}>{t("undo")}</button>
          )}
          <button aria-label={t("dismissUndo")} disabled={busy} onClick={undo.dismiss}>×</button>
        </div>
      )}
    />
  );
}
