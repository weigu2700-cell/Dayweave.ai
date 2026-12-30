import { createMemberLabel } from "@dayweave/ui";
import { matchDraftAssignee, matchTransfer } from "@dayweave/contracts/draft-assignee";
import { localDay } from "@dayweave/contracts/days";
import { ApiError } from "@/lib/http/client";
import { editableTask, type CreateTask, type FamilyTask, type TaskEdit } from "@dayweave/contracts";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useRequiredSession } from "@/features/auth/session/session-provider";
import { useLocalDay } from "../hooks/use-local-day";
import { noteApi } from "../api/note";
import { taskApi } from "../api/tasks";
import { Desk } from "../desk/desk";
import type { SuggestEdit } from "../desk/adjustment-bar";
import type { Item } from "../desk/types";
import type { FamilyPanel } from "./workspace";

export function TaskBoard({ family, token, members, run, busy, title, renderControls }: FamilyPanel) {
  const api = taskApi(token, family.familyId);
  const note = noteApi(token, family.familyId, (error) => run(() => Promise.reject(error)));
  const session = useRequiredSession();
  const today = useLocalDay();
  const [tasks, setTasks] = useState<Item[]>();
  const [undo, setUndo] = useState<{ task: FamilyTask; previous: TaskEdit }>();
  const [undoError, setUndoError] = useState("");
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

  const suggest: SuggestEdit = async (text) => {
    let result: Awaited<ReturnType<SuggestEdit>>;

    await run(async () => {
      const schedule = await api.adjust(text, localDay(new Date()));
      result = { ...schedule, assigneeId: matchTransfer(text, members) };
    });

    return result;
  };

  async function edit(task: FamilyTask, draft: TaskEdit, reverting = false) {
    let message = "未能确认，请刷新后核对。";

    await run(async () => {
      try {
        const saved = await api.update(task.taskId, draft);
        setTasks((items) => items?.map((item) => item.taskId === saved.taskId ? saved : item));
        const previous = { ...editableTask(task), version: saved.version };
        setUndo(reverting ? undefined : { task: saved, previous });
        setUndoError("");
        message = "";
      } catch (error) {
        if (!(error instanceof ApiError && [404, 409].includes(error.status))) {
          throw error;
        }

        // 目标家人离组也会返回 404。重新验证当前用户仍有权限后保留编辑稿。
        setTasks(await api.list());

        if (reverting) {
          message = "记事或成员已更新，无法撤销。";
          return;
        }

        message = error.status === 409
          ? "记事已更新，请关闭后重新打开核对。"
          : "负责人已失效，请重新选择。";
      }
    });

    return message;
  }

  async function update(request: () => Promise<FamilyTask>) {
    await run(async () => {
      const next = await request();
      setTasks((items) => items?.map((item) => item.taskId === next.taskId ? next : item));
    });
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
      edit={edit} suggest={suggest}
      undo={undo && (
        <div className="flex items-center gap-3 rounded-lg border border-blue-100 bg-white px-3 py-2 text-sm shadow-md">
          <span className="max-w-52 truncate">已修改「{undo.task.title}」</span>
          {undoError ? <span role="alert">{undoError}</span> : (
            <button disabled={busy} className="text-blue-600" onClick={async () => {
              setUndoError(await edit(undo.task, undo.previous, true));
            }}>撤销修改</button>
          )}
          <button aria-label="关闭撤销提示" disabled={busy} onClick={() => setUndo(undefined)}>×</button>
        </div>
      )}
      change={(item, completed) => update(() => api.update(item.taskId, { completed }))}
      step={(item, index, done) => update(() => api.setStep(item.taskId, index, done))}
      logout={session.logout} controls={renderControls(true)} />
  );
}
