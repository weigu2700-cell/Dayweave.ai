import type { FamilyTask, TaskDraft } from "@dayweave/contracts";

export type Category = TaskDraft["category"];
export type Person = { id: string; name: string; portrait?: number };
export type Item = FamilyTask & {
  time?: string;
  person?: Person;
  conflict?: string;
  steps?: { title: string; done: boolean }[];
};
