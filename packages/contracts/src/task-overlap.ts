import type { CreateTask, FamilyTask } from '@dayweave/contracts/tasks';

type Schedule = Pick<CreateTask, 'date' | 'time' | 'endTime' | 'assigneeId'> & { completed?: boolean };

function slot(task: Schedule) {
  const { assigneeId } = task;

  if (task.completed || !assigneeId || !task.date || !task.time) {
    return '';
  }

  return `${assigneeId}/${task.date}`;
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
    return others(task).length;
  }

  // 新建草稿没有记事 ID，按实际分配的每个时间点查询。
  function at(schedule: Schedule) {
    const group = slots.get(slot(schedule));

    if (!group || !schedule.time) {
      return [];
    }

    // 旧记录只有时点，不补默认时长。区间左闭右开，首尾相接不冲突。
    const start = schedule.time;

    return [...group.values()].filter(({ time, endTime }) => {
      if (!time || time === start) {
        return time === start;
      }

      return time < start ? !!endTime && start < endTime : !!schedule.endTime && time < schedule.endTime;
    });
  }

  function others(task: FamilyTask, assigneeId = task.assigneeId) {
    return at({ ...task, assigneeId }).filter((other) => other.taskId !== task.taskId);
  }

  return { count, others, at };
}

export type TaskOverlapIndex = ReturnType<typeof taskOverlapIndex>;
