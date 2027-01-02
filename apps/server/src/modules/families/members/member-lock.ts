import type { FamilyMemberSummary } from '@dayweave/contracts';
import { familyIdSchema, memberIdSchema, type MemberId, type UserId } from '@dayweave/contracts/identifiers';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import type { FamilyTransaction } from '../persistence/family-unit-of-work.js';

export const memberParams = z.object({
  familyId: familyIdSchema,
  memberId: memberIdSchema,
});

export async function lockMembers(
  tx: FamilyTransaction,
  userId: UserId,
  { familyId, memberId }: z.infer<typeof memberParams>,
  additionalIds: MemberId[] = [],
): Promise<{ actor: FamilyMemberSummary; target: FamilyMemberSummary }> {
  const user = await tx.users.findActiveForShare(userId);

  if (!user) {
    throw new ForbiddenException();
  }

  const { actor, members } = await tx.members.lockForUpdate(
    user.id,
    familyId,
    [memberId, ...additionalIds],
  );
  const target = members.get(memberId);

  if (!actor || !target || additionalIds.some((id) => !members.has(id))) {
    throw new NotFoundException();
  }

  return { actor, target };
}
