import type { FamilyTask, TaskAdjustment, TaskDraft, TaskEdit } from "@dayweave/contracts";

export type Category = TaskDraft["category"];
export type Person = { id: string; name: string; portrait?: number };
export type Item = FamilyTask & {
  person?: Person;
  conflict?: string;
};

type Suggestion = TaskAdjustment & { assigneeId: TaskEdit["assigneeId"] | undefined };
export type SuggestEdit = (text: string) => Promise<Suggestion | undefined>;
