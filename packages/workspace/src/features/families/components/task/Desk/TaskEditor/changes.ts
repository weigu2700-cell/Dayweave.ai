import { editableTask, type TaskEdit } from "@dayweave/contracts";
import type { useText } from "@/lib/i18n";
import { taskLabels } from "../shared/labels";
import type { Item, Person } from "../types";
import { stepChanges } from "./stepChanges";

// 仅根据草稿和现有任务计算变更预览，不依赖组件状态。
export function changes(item: Item, next: TaskEdit, people: Person[], t: ReturnType<typeof useText>["t"]) {
  const before = editableTask(item);
  const labels = taskLabels(t);

  function name(id: TaskEdit["assigneeId"]) {
    const person = people.find((member) => member.id === id);

    if (!person) {
      return id ? labels.stale : labels.unassigned;
    }

    return [labels.unassigned, labels.stale].includes(person.name) ? labels.memberName(person.name) : person.name;
  }

  const rows = [
    [t("title"), before.title, next.title],
    [labels.category, labels.categories[before.category], labels.categories[next.category]],
    [labels.date, before.date, next.date],
    [labels.time, before.time, next.time],
    [labels.endTime, before.endTime ?? null, next.endTime ?? null],
  ].filter(([, from, to]) => from !== to);

  if (before.assigneeId !== next.assigneeId) {
    rows.push([labels.assignee, name(before.assigneeId), name(next.assigneeId)]);
  }

  return [...rows, ...stepChanges(item.steps ?? [], next.steps, t)];
}
