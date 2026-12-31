import type { TaskEdit, TaskStep } from "@dayweave/contracts";
import type { TFunction } from "i18next";

export function stepChanges(before: TaskStep[], after: TaskEdit["steps"], t: TFunction) {
  const rows: string[][] = [];
  const original = new Map(before.map((step, i) => [step.stepId, { ...step, position: i + 1 }]));
  const order = after.flatMap(({ stepId }) => stepId ? [stepId] : []);
  // 仅比较保留项的相对位置，增删引起的自动位移不算排序。
  const retained = before.map((step) => step.stepId).filter((id) => order.includes(id));

  for (const [index, step] of after.entries()) {
    const previous = step.stepId && original.get(step.stepId);
    const position = index + 1;

    if (!previous) {
      rows.push([t("itemAdded"), "—", `${position}. ${step.title || "…"}`, `new-${index}`]);
    } else if (previous.position !== position && retained.indexOf(previous.stepId) !== order.indexOf(previous.stepId)) {
      rows.push([t("itemOrder"), `${previous.position}. ${previous.title}`, `${position}. ${step.title}`, previous.stepId]);
    } else if (previous.title !== step.title) {
      rows.push([t("item", { index: position }), previous.title, step.title, previous.stepId]);
    }
  }

  for (const { stepId, title, done, position } of original.values()) {
    if (!order.includes(stepId)) {
      const source = done ? `${title} · ${t("done")}` : title;
      rows.push([t("itemRemoved"), `${position}. ${source}`, "—", stepId]);
    }
  }

  return rows;
}
