import {
  familyIdSchema,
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
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { parseRequest } from '../../../common/parse-request.js';
import {
  FamilyUnitOfWork,
  type FamilyTransaction,
} from '../persistence/family-unit-of-work.js';
import { lockMembers, memberParams } from './member-lock.js';
import { leaveFamily, removeMember } from './membership-exit.js';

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
    const { displayName } = parseRequest(addUnlinkedMemberRequestSchema, input);

    return this.withOwner(userId, familyId, (tx, id) =>
      tx.members.addUnlinkedMember(id, displayName),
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
    const target = parseRequest(familyIdSchema, familyId);

    return this.unitOfWork.transaction(async (tx) => {
      const actor = await tx.users.findActiveForShare(userId);

      if (!actor) {
        throw new ForbiddenException();
      }

      const member = await tx.members.findForShare(actor.id, target);

      if (!member) {
        throw new NotFoundException();
      }

      return run(tx, target, member.memberId, member.role);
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

    const parsed = parseRequest(memberParams, { familyId, memberId });

    // 和离组、移除保持同一锁序，不能先锁操作者再单独锁负责人。
    return this.unitOfWork.transaction(async (tx) => {
      const { actor, target } = await lockMembers(tx, userId, parsed, additionalIds);
      return run(tx, parsed.familyId, actor.memberId, actor.role, target);
    });
  }

  async updateDisplayName(
    userId: UserId,
    familyId: unknown,
    memberId: unknown,
    input: unknown,
  ): Promise<FamilyMemberSummary> {
    const parsed = parseRequest(updateParams, { familyId, memberId, input });

    const {
      familyId: family,
      memberId: id,
      input: { displayName },
    } = parsed;

    return this.unitOfWork.transaction(async (tx) => {
      const { actor, target } = await lockMembers(tx, userId, parsed);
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

  removeMember(userId: UserId, familyId: unknown, memberId: unknown) {
    return removeMember(this.unitOfWork, userId, familyId, memberId);
  }

  leaveFamily(userId: UserId, familyId: unknown, memberId: unknown) {
    return leaveFamily(this.unitOfWork, userId, familyId, memberId);
  }

  async listMembers(
    userId: UserId,
    familyId: unknown,
  ): Promise<FamilyMemberSummary[]> {
    const parsed = parseRequest(familyIdSchema, familyId);

    const members = await this.unitOfWork.members.listForActiveUser(
      userId,
      parsed,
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
