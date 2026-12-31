import type { FamilyTask, TaskDraft } from "@dayweave/contracts";
import type { TaskSuggestion, useTaskBoard } from "../../../hooks/use-task-board";

export type TaskTrash = ReturnType<typeof useTaskBoard>["actions"]["trash"];
export type Category = TaskDraft["category"];
export type Person = { id: string; name: string; hasAccount?: boolean; portrait?: number };
export type Item = FamilyTask & {
  person?: Person;
  recipient?: Person;
  conflict?: string;
};

export type SuggestEdit = (text: string) => Promise<TaskSuggestion | undefined>;
