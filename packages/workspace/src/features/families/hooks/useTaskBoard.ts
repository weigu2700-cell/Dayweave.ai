import { needsFamilyAccessCheck } from "@dayweave/api-client/access";
import type { Message } from "@/lib/i18n/messages";
import type {
  CreateTask,
  FamilyMemberSummary,
  FamilySummary,
  FamilyTask,
  TaskEdit,
  TaskHandoff,
  WeeklyTimeChange,
} from "@dayweave/contracts";
import { taskSuggestions } from "../utils/taskSuggestions";
import { useTaskList } from "./useTaskList";
import { useTaskUndo } from "./useTaskUndo";
import { useDeskSync } from "./useDeskSync";
import { ApiError } from "@/lib/api/client";
import { noteApi } from "../api/note";
import { taskApi } from "../api/tasks";
import type { useWorkspace } from "./useWorkspace";

export type { TaskSuggestion } from "../utils/taskSuggestions";

export function useTaskBoard(
  token: string,
  family: FamilySummary,
  initialMembers: readonly FamilyMemberSummary[],
  busy: boolean,
  run: ReturnType<typeof useWorkspace>["run"],
) {
  const api = taskApi(token, family.familyId);
  const deny = (error: ApiError) => run(() => Promise.reject(error));
  const { tasks, setTasks, replaceTask, failed, load } = useTaskList(api.list, run);
  const { undo, recordEdit, recordTimes, invalidate } = useTaskUndo(tasks, (entry) =>
    "weekly" in entry ? applyTimes(entry.weekly) : edit(entry.task, entry.previous, true),
  );

  const sync = useDeskSync(token, family, busy, tasks, setTasks, deny);
  const members = sync.members ?? initialMembers;
  const note = { transfer: noteApi(token, family.familyId, deny), latest: sync.latest };

  const { generate, suggest } = taskSuggestions(api, members, run);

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
        recordEdit(task, saved, reverting);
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
        recordTimes(saved, before);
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

        invalidate(saved.taskId);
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
        invalidate(saved.taskId);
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

  return {
    tasks,
    members,
    stale: sync.stale,
    failed,
    load,
    actions: { inbox: sync.inbox, votes: sync.votes, note, save, generate, suggest, edit, retime, handoff, change, step, trash: { list: api.trash, move, deny, members } },
    undo,
  };
}
