import type { CreateTaskRequest, FamilyTask, TaskHandoff, TaskTrashChange, WeeklyTimeChange } from '@dayweave/contracts';
import type { UserId } from '@dayweave/contracts/identifiers';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FamilyMembersService } from '../members/family-members.service.js';
import type { TaskChange } from '../persistence/family-unit-of-work.js';

@Injectable()
export class FamilyTasksService {
  constructor(private readonly members: FamilyMembersService) {}

  list(userId: UserId, family: string) {
    return this.members.withMember(userId, family, (tx, id) =>
      tx.tasks.list(id),
    );
  }

  trash(userId: UserId, family: string) {
    return this.members.withMember(userId, family, (tx, id, member) =>
      tx.tasks.trash(id, member),
    );
  }

  move(userId: UserId, family: string, taskId: string, change: TaskTrashChange) {
    return this.members.withMember(userId, family, async (tx, id, member) => {
      const task = await tx.tasks.move(id, member, taskId, change);

      if (!task) {
        throw new NotFoundException();
      }

      if (task === 'conflict') {
        throw new ConflictException();
      }

      return task;
    });
  }

  async create(userId: UserId, family: string, draft: CreateTaskRequest) {
    const targets = draft.rotation ?? (draft.assigneeId ? [draft.assigneeId] : []);
    let task: FamilyTask | FamilyTask[] | undefined;

    try {
      task = await this.members.withTargetMembers(userId, family, targets, (tx, id) =>
        tx.tasks.create(id, draft, userId),
      );
    } catch (error) {
      if (!(error instanceof NotFoundException) || !draft.submissionId || !targets.length) {
        throw error;
      }

      // 原负责人可能已离组。重新核验当前成员，只读原提交，不能再创建。
      task = await this.members.withMember(userId, family, (tx, id) =>
        tx.tasks.replay(id, draft, userId),
      );
    }

    if (!task) {
      throw new ConflictException();
    }

    return task;
  }

  handoff(userId: UserId, family: string, taskId: string, change: TaskHandoff) {
    const targets = change.action === 'request' ? [change.recipientId] : [];

    return this.members.withTargetMembers(userId, family, targets, async (tx, id, actor, _role, recipient) => {
      const task = await tx.tasks.lockForHandoff(id, taskId);

      if (!task) {
        throw new NotFoundException();
      }

      // 每次交接都推进版本，旧页面不能回应同一人重新发出的请求。
      if (task.version !== change.version || task.completed) {
        throw new ConflictException();
      }

      if (change.action === 'request') {
        if (task.assigneeId !== actor || !recipient?.hasAccount || recipient.memberId === actor) {
          throw new ForbiddenException();
        }

        if (task.handoffTo) {
          throw new ConflictException();
        }

        return tx.tasks.setHandoff(id, taskId, recipient.memberId);
      }

      if (!task.handoffTo) {
        throw new ConflictException();
      }

      const allowed = change.action === 'withdraw' ? task.assigneeId : task.handoffTo;

      if (actor !== allowed) {
        throw new ForbiddenException();
      }

      return tx.tasks.setHandoff(id, taskId, null, change.action === 'accept' ? actor : undefined);
    });
  }

  setWeeklyTime(userId: UserId, family: string, changes: WeeklyTimeChange) {
    return this.members.withMember(userId, family, async (tx, id) => {
      const saved = await tx.tasks.setWeeklyTime(id, changes);

      if (!saved) {
        throw new ConflictException();
      }

      return saved;
    });
  }

  setStep(
    userId: UserId,
    family: string,
    taskId: string,
    stepId: string,
    done: boolean,
  ) {
    return this.members.withMember(userId, family, async (tx, id) => {
      const task = await tx.tasks.setStep(id, taskId, stepId, done);

      if (!task) {
        throw new NotFoundException();
      }

      return task;
    });
  }

  update(userId: UserId, family: string, taskId: string, change: TaskChange) {
    return this.members.withTargetMembers(
      userId,
      family,
      'assigneeId' in change && change.assigneeId ? [change.assigneeId] : [],
      async (tx, id) => {
        const task = await tx.tasks.update(id, taskId, change);

        if (task === 'invalid-steps') {
          throw new BadRequestException();
        }

        if (task === 'conflict') {
          throw new ConflictException();
        }

        if (!task) {
          throw new NotFoundException();
        }

        return task;
      },
    );
  }
}
