import type { FamilyTask, TaskDraft } from "@dayweave/contracts";
import type { TaskSuggestion } from "../hooks/use-task-board";

export type Category = TaskDraft["category"];
export type Person = { id: string; name: string; portrait?: number };
export type Item = FamilyTask & {
  person?: Person;
  conflict?: string;
};

export type SuggestEdit = (text: string) => Promise<TaskSuggestion | undefined>;
