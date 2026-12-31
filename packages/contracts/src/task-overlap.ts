import type { CreateTask, FamilyTask } from '@dayweave/contracts/tasks';

type Schedule = Pick<CreateTask, 'date' | 'time' | 'assigneeId'> & { completed?: boolean };

function slot(task: Schedule) {
  const { assigneeId } = task;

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

  // 新建草稿没有记事 ID，按实际分配的每个时间点查询。
  function at(schedule: Schedule) {
    const group = slots.get(slot(schedule));
    return group ? [...group.values()] : [];
  }

  function others(task: FamilyTask, assigneeId = task.assigneeId) {
    return at({ ...task, assigneeId }).filter((other) => other.taskId !== task.taskId);
  }

  return { count, others, at };
}

export type TaskOverlapIndex = ReturnType<typeof taskOverlapIndex>;
