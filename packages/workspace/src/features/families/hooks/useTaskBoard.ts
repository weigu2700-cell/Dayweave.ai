import { needsFamilyAccessCheck } from "../api/access";
import type { Message } from "@/lib/i18n/messages";
import {
  editableTask,
  type CreateTask,
  type FamilyMemberSummary,
  type FamilySummary,
  type FamilyTask,
  type TaskAdjustment,
  type TaskEdit,
  type TaskHandoff,
  type WeeklyTimeChange,
} from "@dayweave/contracts";
import { matchTransfer, prepareDraftInput } from "@dayweave/contracts/draft-assignee";
import { localDay } from "@dayweave/contracts/days";
import { useDeskSync } from "./useDeskSync";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ApiError } from "@/lib/api/client";
import { noteApi } from "../api/note";
import { taskApi } from "../api/tasks";
import type { useWorkspace } from "./useWorkspace";

export type TaskSuggestion = TaskAdjustment & { assigneeId: TaskEdit["assigneeId"] | undefined };

type Undo = { task: FamilyTask; previous: TaskEdit } | { weekly: WeeklyTimeChange };

function undoIds(undo: Undo) {
  return "weekly" in undo ? undo.weekly.map(({ taskId }) => taskId) : [undo.task.taskId];
}

export function useTaskBoard(
  token: string,
  family: FamilySummary,
  initialMembers: readonly FamilyMemberSummary[],
  busy: boolean,
  run: ReturnType<typeof useWorkspace>["run"],
) {
  const api = taskApi(token, family.familyId);
  const deny = (error: ApiError) => run(() => Promise.reject(error));
  const [tasks, setTasks] = useState<FamilyTask[]>();
  const [undo, setUndo] = useState<Undo>();
  const [undoError, setUndoError] = useState<Message | "">("");
  const [failed, setFailed] = useState(false);
  const initialLoad = useRef<Promise<void> | null>(null);

  const sync = useDeskSync(token, family, busy, tasks, setTasks, deny);
  const members = sync.members ?? initialMembers;
  const note = { transfer: noteApi(token, family.familyId, deny), latest: sync.latest };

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

  async function save(draft: CreateTask, submissionId: string): Promise<FamilyTask | Message> {
    let result: FamilyTask | Message = "saveUnconfirmed";

    await run(async () => {
      try {
        const saved = await api.create({ ...draft, submissionId });
        // 响应丢失后，前台同步可能已经取回整组或其中几次。
        const ids = new Set(saved.map((task) => task.taskId));
        setTasks((items) => [...saved, ...(items ?? []).filter((item) => !ids.has(item.taskId))]);
        result = saved[0];
      } catch (error) {
        if (error instanceof ApiError && [400, 409].includes(error.status)) {
          result = error.status === 409 ? "saveConflict" : "invalidTask";
        } else if (needsFamilyAccessCheck(error)) {
          throw error;
        }
      }
    });

    return result;
  }

  async function generate(text: string) {
    let draft: CreateTask | undefined;

    await run(async () => {
      const input = prepareDraftInput(text, members);
      const suggestion = await api.generate(input.text, localDay(new Date()));

      if (suggestion) {
        draft = { ...suggestion, assigneeId: input.assigneeId };
      }
    });

    return draft;
  }

  async function suggest(text: string) {
    let result: TaskSuggestion | undefined;

    await run(async () => {
      const schedule = await api.adjust(text, localDay(new Date()));
      result = { ...schedule, assigneeId: matchTransfer(text, members) };
    });

    return result;
  }

  function replaceTask(next: FamilyTask) {
    setTasks((items) => items?.map((item) => item.taskId === next.taskId ? next : item));
  }

  async function edit(task: FamilyTask, draft: TaskEdit, reverting = false) {
    let message: Message | "" = "editFailed";

    await run(async () => {
      try {
        const kept = new Set(draft.steps.map((step) => step.stepId));
        const removedSteps = (task.steps ?? [])
          .filter((step) => !kept.has(step.stepId))
          .map(({ stepId, done }) => ({ stepId, done }));
        const saved = await api.update(task.taskId, { ...draft, removedSteps });
        replaceTask(saved);
        const previous: TaskEdit = {
          ...editableTask(task), version: saved.version, restoreRemoved: true,
          ...(saved.endTime && !task.endTime && { endTime: null }),
        };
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
          message = "undoFailed";
          return;
        }

        message = error.status === 409
          ? "taskChanged"
          : "invalidAssignee";
      }
    });

    return message;
  }

  function retime(selected: FamilyTask[], time: string | null) {
    const changes = selected.map(({ taskId, version }) => ({ taskId, version, time }));
    const before = new Map(selected.map(({ taskId, time }) => [taskId, time ?? null]));
    return applyTimes(changes, before);
  }

  async function applyTimes(changes: WeeklyTimeChange, before?: Map<string, string | null>) {
    let message: Message | "" = "editFailed";

    await run(async () => {
      try {
        const saved = await api.retime(changes);
        setTasks((items) => items?.map((item) => saved.get(item.taskId) ?? item));
        // 各次原钟点可以不同。撤销只按本次保存后的版本回写，避免覆盖后续编辑。
        const previous = before && Array.from(saved.values(), ({ taskId, version }) => ({
          taskId, version, time: before.get(taskId) ?? null,
        }));
        setUndo(previous ? { weekly: previous } : undefined);
        setUndoError("");
        message = "";
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 409)) {
          throw error;
        }

        setTasks(await api.list());
        message = before ? "weeklyConflict" : "undoFailed";
      }
    });

    return message;
  }

  async function update(request: () => Promise<FamilyTask>) {
    await run(async () => {
      try {
        replaceTask(await request());
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) {
          throw error;
        }

        // 另一位家人可能刚删除了这条记事。仍有权限时只刷新列表。
        setTasks(await api.list());
      }
    });
  }

  function change(task: FamilyTask, completed: boolean) {
    return update(() => api.update(task.taskId, { completed }));
  }

  function step(task: FamilyTask, stepId: string, done: boolean) {
    return update(() => api.setStep(task.taskId, stepId, done));
  }

  async function move(task: Pick<FamilyTask, "taskId" | "version">, trashed: boolean) {
    let failure: Message | "" = "unconfirmed";

    await run(async () => {
      try {
        const saved = await api.move(task.taskId, task.version, trashed);

        setTasks((items) => {
          const rest = items?.filter((item) => item.taskId !== saved.taskId) ?? [];
          return trashed ? rest : [saved, ...rest];
        });

        setUndo((previous) => previous && undoIds(previous).includes(saved.taskId) ? undefined : previous);
        failure = "";
      } catch (error) {
        if (!(error instanceof ApiError && [404, 409].includes(error.status))) {
          throw error;
        }

        // 记事失效与整个家庭失权都可能返回 404，重新核对访问权。
        setTasks(await api.list());
        failure = "trashChanged";
      }
    });

    return failure;
  }

  async function handoff(task: FamilyTask, change: TaskHandoff) {
    let failure: Message | "" = "editFailed";

    await run(async () => {
      try {
        const saved = await api.handoff(task.taskId, change);
        replaceTask(saved);
        setUndo((previous) => previous && undoIds(previous).includes(saved.taskId) ? undefined : previous);
        failure = "";
      } catch (error) {
        if (!(error instanceof ApiError && [403, 404, 409].includes(error.status))) {
          throw error;
        }

        // 目标成员离组与当前账号失权要分开处理。
        setTasks(await api.list());
        sync.refresh();
        failure = error.status === 409 ? "taskChanged" : "handoffUnavailable";
      }
    });

    return failure;
  }

  async function revert() {
    if (undo) {
      setUndoError("weekly" in undo ? await applyTimes(undo.weekly) : await edit(undo.task, undo.previous, true));
    }
  }

  const visibleUndo = undo && undoIds(undo).every((id) => tasks?.some((task) => task.taskId === id)) ? undo : undefined;
  return {
    tasks,
    members,
    stale: sync.stale,
    failed,
    load,
    actions: { votes: sync.votes, note, save, generate, suggest, edit, retime, handoff, change, step, trash: { list: api.trash, move, deny, members } },
    undo: visibleUndo && {
      label: "weekly" in visibleUndo ? visibleUndo.weekly.length : visibleUndo.task.title,
      error: undoError, revert, dismiss: () => setUndo(undefined),
    },
  };
}
