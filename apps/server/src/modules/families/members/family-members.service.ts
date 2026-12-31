import {
  familyIdSchema,
  memberIdSchema,
  type UserId,
  type FamilyId,
  type MemberId,
} from '@dayweave/contracts/identifiers';
import {
  addUnlinkedMemberRequestSchema,
  type FamilyMemberSummary,
  type FamilyRole,
  updateMemberDisplayNameRequestSchema,
} from '@dayweave/contracts';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import {
  FamilyUnitOfWork,
  type FamilyTransaction,
} from '../persistence/family-unit-of-work.js';

const memberParams = z.object({
  familyId: familyIdSchema,
  memberId: memberIdSchema,
});
const updateParams = memberParams.extend({
  input: updateMemberDisplayNameRequestSchema,
});

@Injectable()
export class FamilyMembersService {
  constructor(private readonly unitOfWork: FamilyUnitOfWork) {}

  async addUnlinkedMember(
    userId: UserId,
    familyId: unknown,
    input: unknown,
  ): Promise<FamilyMemberSummary> {
    const parsed = addUnlinkedMemberRequestSchema.safeParse(input);

    if (!parsed.success) {
      throw new BadRequestException();
    }

    return this.withOwner(userId, familyId, (tx, id) =>
      tx.members.addUnlinkedMember(id, parsed.data.displayName),
    );
  }

  async withOwner<T>(
    userId: UserId,
    familyId: unknown,
    run: (
      tx: FamilyTransaction,
      familyId: FamilyId,
      memberId: MemberId,
    ) => Promise<T>,
  ): Promise<T> {
    return this.withMember(userId, familyId, (tx, id, memberId, role) => {
      if (role !== 'owner') {
        throw new ForbiddenException();
      }

      return run(tx, id, memberId);
    });
  }

  async withMember<T>(
    userId: UserId,
    familyId: unknown,
    run: (
      tx: FamilyTransaction,
      id: FamilyId,
      memberId: MemberId,
      role: FamilyRole,
    ) => Promise<T>,
  ): Promise<T> {
    const target = familyIdSchema.safeParse(familyId);

    if (!target.success) {
      throw new BadRequestException();
    }

    return this.unitOfWork.transaction(async (tx) => {
      const actor = await tx.users.findActiveForShare(userId);

      if (!actor) {
        throw new ForbiddenException();
      }

      const member = await tx.members.findForShare(actor.id, target.data);

      if (!member) {
        throw new NotFoundException();
      }

      return run(tx, target.data, member.memberId, member.role);
    });
  }

  async withTargetMembers<T>(
    userId: UserId,
    familyId: unknown,
    memberIds: MemberId[],
    run: (
      tx: FamilyTransaction,
      id: FamilyId,
      actor: MemberId,
      role: FamilyRole,
      target?: FamilyMemberSummary,
    ) => Promise<T>,
  ): Promise<T> {
    const [memberId, ...additionalIds] = memberIds;

    if (!memberId) {
      return this.withMember(userId, familyId, run);
    }

    const parsed = memberParams.safeParse({ familyId, memberId });

    if (!parsed.success) {
      throw new BadRequestException();
    }

    // 和离组、移除保持同一锁序，不能先锁操作者再单独锁负责人。
    return this.unitOfWork.transaction(async (tx) => {
      const { actor, target } = await this.lockMembers(tx, userId, parsed.data, additionalIds);
      return run(tx, parsed.data.familyId, actor.memberId, actor.role, target);
    });
  }

  async updateDisplayName(
    userId: UserId,
    familyId: unknown,
    memberId: unknown,
    input: unknown,
  ): Promise<FamilyMemberSummary> {
    const parsed = updateParams.safeParse({ familyId, memberId, input });

    if (!parsed.success) {
      throw new BadRequestException();
    }

    const {
      familyId: family,
      memberId: id,
      input: { displayName },
    } = parsed.data;

    return this.unitOfWork.transaction(async (tx) => {
      const { actor, target } = await this.lockMembers(tx, userId, parsed.data);
      const self = actor.memberId === target.memberId;

      if (!self && (actor.role !== 'owner' || target.hasAccount)) {
        throw new ForbiddenException();
      }

      if (target.displayName === displayName) {
        return target;
      }

      return tx.members.updateDisplayName(family, id, displayName);
    });
  }

  async removeMember(
    userId: UserId,
    familyId: unknown,
    memberId: unknown,
  ): Promise<void> {
    const parsed = memberParams.safeParse({ familyId, memberId });

    if (!parsed.success) {
      throw new BadRequestException();
    }

    await this.unitOfWork.transaction(async (tx) => {
      const { actor, target } = await this.lockMembers(tx, userId, parsed.data);

      if (actor.role !== 'owner' || target.role !== 'member') {
        throw new ForbiddenException();
      }

      await tx.members.markRemoved(parsed.data.familyId, target.memberId);
    });
  }

  async leaveFamily(
    userId: UserId,
    familyId: unknown,
    memberId: unknown,
  ): Promise<void> {
    const parsed = memberParams.safeParse({ familyId, memberId });

    if (!parsed.success) {
      throw new BadRequestException();
    }

    await this.unitOfWork.transaction(async (tx) => {
      const { actor, target } = await this.lockMembers(tx, userId, parsed.data);

      // 退出只针对本人这一次加入的关系，旧请求不能影响重新加入后的成员。
      if (actor.memberId !== target.memberId) {
        throw new NotFoundException();
      }

      if (actor.role !== 'member') {
        throw new ForbiddenException();
      }

      await tx.members.markRemoved(parsed.data.familyId, actor.memberId);
    });
  }

  private async lockMembers(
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

  async listMembers(
    userId: UserId,
    familyId: unknown,
  ): Promise<FamilyMemberSummary[]> {
    const parsed = familyIdSchema.safeParse(familyId);

    if (!parsed.success) {
      throw new BadRequestException();
    }

    const members = await this.unitOfWork.members.listForActiveUser(
      userId,
      parsed.data,
    );

    if (members === null) {
      throw new ForbiddenException();
    }

    if (members.length === 0) {
      throw new NotFoundException();
    }

    return members;
  }
}
