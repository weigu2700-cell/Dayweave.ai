import { createMemberLabel } from "@dayweave/ui";
import { matchDraftAssignee } from "@dayweave/contracts/draft-assignee";
import { localDay } from "@dayweave/contracts/days";
import type { CreateTask, FamilyTask } from "@dayweave/contracts";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { useLocalDay } from "../hooks/use-local-day";
import { noteApi } from "../api/note";
import { taskApi } from "../api/tasks";
import { Desk } from "../desk/desk";
import type { Item } from "../desk/types";
import type { FamilyPanel } from "./workspace";

export function TaskBoard({ family, token, members, run, busy, title, renderControls }: FamilyPanel) {
  const api = taskApi(token, family.familyId);
  const note = noteApi(token, family.familyId, (error) => run(() => Promise.reject(error)));
  const session = useRequiredSession();
  const today = useLocalDay();
  const [tasks, setTasks] = useState<Item[]>();
  const [failed, setFailed] = useState(false);
  const initialLoad = useRef<Promise<void> | null>(null);

  const load = () => run(async () => {
    try {
      setTasks(await api.list());
      setFailed(false);
    } catch (error) {
      setFailed(true);
      throw error;
    }
  });

  const start = useEffectEvent(load);

  useEffect(() => {
    // 同一成员面板只请求一次，避免旧列表覆盖后续勾选。
    initialLoad.current ??= start();
  }, []);

  async function save(draft: CreateTask) {
    let saved = false;

    await run(async () => {
      const task = await api.create(draft);
      setTasks((items) => [task, ...(items ?? [])]);
      saved = true;
    });

    return saved;
  }

  async function generate(text: string) {
    let draft: CreateTask | undefined;

    await run(async () => {
      const suggestion = await api.generate(text, localDay(new Date()));

      if (suggestion) {
        draft = { ...suggestion, assigneeId: matchDraftAssignee(text, members) };
      }
    });

    return draft;
  }

  async function update(request: () => Promise<FamilyTask>) {
    let saved = false;

    await run(async () => {
      const next = await request();
      setTasks((items) => items?.map((item) => item.taskId === next.taskId ? next : item));
      saved = true;
    });

    return saved;
  }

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
    <Desk note={note} title={title} people={people} items={items ?? []} busy={!tasks || busy || session.busy}
      today={today} save={save} generate={generate}
      schedule={(item, value) => update(() => api.update(item.taskId, { ...value, version: item.version }))}
      assign={(item, id) => update(() => api.assign(item.taskId, id, item.version))}
      change={(item, completed) => update(() => api.update(item.taskId, { completed }))}
      step={(item, index, done) => update(() => api.setStep(item.taskId, index, done))}
      logout={session.logout} controls={renderControls(true)} />
  );
}
