import type { FamilyTask, TaskDraft } from "@dayweave/contracts";

export type Category = TaskDraft["category"];
export type Person = { id: string; name: string; portrait?: number };
export type Item = FamilyTask & {
  time?: string;
  person?: Person;
  conflict?: string;
  steps?: { title: string; done: boolean }[];
};
export const names = { 孩子: "孩子成长", 家务: "家务日常", 采购: "家庭采购", 出游: "休闲出游", 其他: "其他" };
