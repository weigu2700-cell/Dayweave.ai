import type { CreateTask, TaskTrashChange } from '@dayweave/contracts';
import type { UserId } from '@dayweave/contracts/identifiers';
import {
  BadRequestException,
  ConflictException,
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

  create(userId: UserId, family: string, draft: CreateTask) {
    return this.members.withTargetMember(
      userId,
      family,
      draft.assigneeId,
      (tx, id) => tx.tasks.create(id, draft),
    );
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
    return this.members.withTargetMember(
      userId,
      family,
      'assigneeId' in change ? change.assigneeId : null,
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
