import type { FamilyTask } from '@dayweave/contracts/tasks';

function slot(task: FamilyTask, assigneeId = task.assigneeId) {
  if (task.completed || !assigneeId || !task.date || !task.time) {
    return '';
  }

  return `${assigneeId}/${task.date}/${task.time}`;
}

// 只传同一家庭已授权的记事，在按分类或成员筛选前建索引。
export function taskOverlapIndex(tasks: readonly FamilyTask[]) {
  const slots = new Map<string, Map<string, FamilyTask>>();

  for (const task of tasks) {
    const key = slot(task);

    if (!key) {
      continue;
    }

    const group = slots.get(key) ?? new Map<string, FamilyTask>();
    group.set(task.taskId, task);
    slots.set(key, group);
  }

  function count(task: FamilyTask) {
    const group = slots.get(slot(task));
    return group ? group.size - Number(group.has(task.taskId)) : 0;
  }

  function others(task: FamilyTask, assigneeId = task.assigneeId) {
    const group = slots.get(slot(task, assigneeId));
    return group ? [...group.values()].filter((other) => other.taskId !== task.taskId) : [];
  }

  return { count, others };
}

export type TaskOverlapIndex = ReturnType<typeof taskOverlapIndex>;
