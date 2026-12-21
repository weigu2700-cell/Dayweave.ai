import {
  familyIdSchema,
  memberIdSchema,
  type UserId,
  type FamilyId,
  type MemberId,
} from '@dayweave/contracts/identifiers';
import type {
  AddUnlinkedMemberRequest,
  FamilyMemberSummary,
  UpdateMemberDisplayNameRequest,
} from '@dayweave/contracts';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import {
  Database,
  type DatabaseTransaction,
} from '../../database/database.provider.js';
import { UsersRepository } from '../users/users.repository.js';
import { FamilyMembersRepository } from './family-members.repository.js';
import { memberDisplayName } from './family-validation.js';

const memberInput = z.strictObject({
  displayName: memberDisplayName,
}) satisfies z.ZodType<AddUnlinkedMemberRequest>;

const memberParams = z.object({
  familyId: familyIdSchema,
  memberId: memberIdSchema,
});
const updateParams = memberParams.extend({
  input: memberInput satisfies z.ZodType<UpdateMemberDisplayNameRequest>,
});

@Injectable()
export class FamilyMembersService {
  constructor(
    private readonly database: Database,
    private readonly users: UsersRepository,
    private readonly members: FamilyMembersRepository,
  ) {}

  async addUnlinkedMember(
    userId: UserId,
    familyId: unknown,
    input: unknown,
  ): Promise<FamilyMemberSummary> {
    const parsed = memberInput.safeParse(input);
    if (!parsed.success) throw new BadRequestException();

    return this.withOwner(userId, familyId, (tx, id) =>
      this.members.addUnlinkedMember(tx, id, parsed.data.displayName),
    );
  }

  async withOwner<T>(
    userId: UserId,
    familyId: unknown,
    run: (
      tx: DatabaseTransaction,
      familyId: FamilyId,
      memberId: MemberId,
    ) => Promise<T>,
  ): Promise<T> {
    const target = familyIdSchema.safeParse(familyId);
    if (!target.success) throw new BadRequestException();

    return this.database.db.transaction(async (tx) => {
      const actor = await this.users.findActiveForShare(tx, userId);
      if (!actor) throw new ForbiddenException();

      const member = await this.members.findForShare(tx, actor.id, target.data);
      if (!member) throw new NotFoundException();
      if (member.role !== 'owner') throw new ForbiddenException();
      return run(tx, target.data, member.memberId);
    });
  }

  async updateDisplayName(
    userId: UserId,
    familyId: unknown,
    memberId: unknown,
    input: unknown,
  ): Promise<FamilyMemberSummary> {
    const parsed = updateParams.safeParse({ familyId, memberId, input });
    if (!parsed.success) throw new BadRequestException();
    const {
      familyId: family,
      memberId: id,
      input: { displayName },
    } = parsed.data;

    return this.database.db.transaction(async (tx) => {
      const { actor, target } = await this.lockMembers(tx, userId, parsed.data);
      const self = actor.memberId === target.memberId;
      if (!self && (actor.role !== 'owner' || target.hasAccount)) {
        throw new ForbiddenException();
      }

      if (target.displayName === displayName) return target;
      return this.members.updateDisplayName(tx, family, id, displayName);
    });
  }

  async removeMember(
    userId: UserId,
    familyId: unknown,
    memberId: unknown,
  ): Promise<void> {
    const parsed = memberParams.safeParse({ familyId, memberId });
    if (!parsed.success) throw new BadRequestException();

    await this.database.db.transaction(async (tx) => {
      const { actor, target } = await this.lockMembers(tx, userId, parsed.data);
      if (actor.role !== 'owner' || target.role !== 'member') {
        throw new ForbiddenException();
      }
      await this.members.markRemoved(tx, parsed.data.familyId, target.memberId);
    });
  }

  private async lockMembers(
    tx: DatabaseTransaction,
    userId: UserId,
    { familyId, memberId }: z.infer<typeof memberParams>,
  ): Promise<{ actor: FamilyMemberSummary; target: FamilyMemberSummary }> {
    const user = await this.users.findActiveForShare(tx, userId);
    if (!user) throw new ForbiddenException();
    const { actor, target } = await this.members.lockForUpdate(
      tx,
      user.id,
      familyId,
      memberId,
    );
    if (!actor || !target) throw new NotFoundException();
    return { actor, target };
  }

  async listMembers(
    userId: UserId,
    familyId: unknown,
  ): Promise<FamilyMemberSummary[]> {
    const parsed = familyIdSchema.safeParse(familyId);
    if (!parsed.success) throw new BadRequestException();

    const members = await this.members.listForActiveUser(
      this.database.db,
      userId,
      parsed.data,
    );
    if (members === null) throw new ForbiddenException();
    if (members.length === 0) throw new NotFoundException();
    return members;
  }
}
