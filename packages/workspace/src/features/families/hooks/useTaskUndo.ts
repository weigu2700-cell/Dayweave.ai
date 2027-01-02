import { editableTask, type FamilyTask, type TaskEdit, type WeeklyTimeChange } from "@dayweave/contracts";
import { useState } from "react";
import type { Message } from "@/lib/i18n/messages";

type Undo = { task: FamilyTask; previous: TaskEdit } | { weekly: WeeklyTimeChange };

function undoIds(undo: Undo) {
  return "weekly" in undo ? undo.weekly.map(({ taskId }) => taskId) : [undo.task.taskId];
}

export function useTaskUndo(
  tasks: FamilyTask[] | undefined,
  restore: (undo: Undo) => Promise<Message | "">,
) {
  const [undo, setUndo] = useState<Undo>();
  const [error, setError] = useState<Message | "">("");

  function recordEdit(task: FamilyTask, saved: FamilyTask, reverting: boolean) {
    const previous: TaskEdit = {
      ...editableTask(task), version: saved.version, restoreRemoved: true,
      ...(saved.endTime && !task.endTime && { endTime: null }),
    };
    setUndo(reverting ? undefined : { task: saved, previous });
    setError("");
  }

  function recordTimes(saved: Map<string, FamilyTask>, before?: Map<string, string | null>) {
    // 各次原钟点可以不同。撤销只按本次保存后的版本回写，避免覆盖后续编辑。
    const previous = before && Array.from(saved.values(), ({ taskId, version }) => ({
      taskId, version, time: before.get(taskId) ?? null,
    }));
    setUndo(previous ? { weekly: previous } : undefined);
    setError("");
  }

  function invalidate(taskId: string) {
    setUndo((previous) => previous && undoIds(previous).includes(taskId) ? undefined : previous);
  }

  const visible = undo && undoIds(undo).every((id) => tasks?.some((task) => task.taskId === id));
  return {
    recordEdit, recordTimes, invalidate,
    undo: visible ? {
      label: "weekly" in undo ? undo.weekly.length : undo.task.title,
      error,
      revert: async () => setError(await restore(undo)),
      dismiss: () => setUndo(undefined),
    } : undefined,
  };
}
