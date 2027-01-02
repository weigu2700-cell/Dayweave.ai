import type { UserId } from '@dayweave/contracts/identifiers';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { parseRequest } from '../../../common/parse-request.js';
import type { FamilyUnitOfWork } from '../persistence/family-unit-of-work.js';
import { lockMembers, memberParams } from './member-lock.js';

export async function removeMember(
  unitOfWork: FamilyUnitOfWork,
  userId: UserId,
  familyId: unknown,
  memberId: unknown,
): Promise<void> {
  const parsed = parseRequest(memberParams, { familyId, memberId });

  await unitOfWork.transaction(async (tx) => {
    const { actor, target } = await lockMembers(tx, userId, parsed);

    if (actor.role !== 'owner' || target.role !== 'member') {
      throw new ForbiddenException();
    }

    await tx.members.markRemoved(parsed.familyId, target.memberId);
  });
}

export async function leaveFamily(
  unitOfWork: FamilyUnitOfWork,
  userId: UserId,
  familyId: unknown,
  memberId: unknown,
): Promise<void> {
  const parsed = parseRequest(memberParams, { familyId, memberId });

  await unitOfWork.transaction(async (tx) => {
    const { actor, target } = await lockMembers(tx, userId, parsed);

    // 退出只针对本人这一次加入的关系，旧请求不能影响重新加入后的成员。
    if (actor.memberId !== target.memberId) {
      throw new NotFoundException();
    }

    if (actor.role !== 'member') {
      throw new ForbiddenException();
    }

    await tx.members.markRemoved(parsed.familyId, actor.memberId);
  });
}
