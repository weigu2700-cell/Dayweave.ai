import { randomUUID } from 'node:crypto';
import type { TaskEdit, TaskStep } from '@dayweave/contracts';

type Checklist = { steps: TaskStep[]; removedSteps: TaskStep[] };

export function editTaskSteps(current: Checklist, edit: TaskEdit) {
  const { steps, removedSteps, restoreRemoved, ...fields } = edit;
  const remaining = new Map(current.steps.map((step) => [step.stepId, step]));
  const restored = new Map(restoreRemoved ? current.removedSteps.map((step) => [step.stepId, step]) : []);
  const next: TaskStep[] = [];

  for (const { stepId, title } of steps) {
    if (!stepId) {
      next.push({ stepId: randomUUID(), title, done: false });
      continue;
    }

    const step = remaining.get(stepId) ?? restored.get(stepId);

    if (!step || (restored.has(stepId) && step.title !== title)) {
      return 'invalid-steps';
    }

    // 每个标识只消费一次，同名子项也不能互换完成状态。
    next.push({ ...step, title });
    remaining.delete(stepId);
    restored.delete(stepId);
  }

  if (restored.size || remaining.size !== removedSteps.length) {
    return 'invalid-steps';
  }

  const removed: TaskStep[] = [];

  for (const { stepId, done } of removedSteps) {
    const step = remaining.get(stepId);

    if (!step) {
      return 'invalid-steps';
    }

    // 勾选不递增编辑版本，删除时单独比对打开详情时的状态。
    if (step.done !== done) {
      return 'conflict';
    }

    removed.push(step);
    remaining.delete(stepId);
  }

  return { ...fields, steps: next, removedSteps: restoreRemoved ? [] : removed };
}
