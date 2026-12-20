import type {
  AddUnlinkedMemberRequest,
  FamilyMemberSummary,
} from '@dayweave/contracts';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { Database } from '../../database/database.provider.js';
import { UsersRepository } from '../users/users.repository.js';
import { FamilyMembersRepository } from './family-members.repository.js';
import { memberDisplayName } from './member-display-name.js';

const memberInput = z.strictObject({
  displayName: memberDisplayName,
}) satisfies z.ZodType<AddUnlinkedMemberRequest>;

@Injectable()
export class FamilyMembersService {
  constructor(
    private readonly database: Database,
    private readonly users: UsersRepository,
    private readonly members: FamilyMembersRepository,
  ) {}

  async addUnlinkedMember(
    userId: string,
    familyId: unknown,
    input: unknown,
  ): Promise<FamilyMemberSummary> {
    const target = z.uuid().safeParse(familyId);
    const parsed = memberInput.safeParse(input);
    if (!target.success || !parsed.success) throw new BadRequestException();

    return this.database.db.transaction(async (tx) => {
      const actor = await this.users.findActiveForShare(tx, userId);
      if (!actor) throw new ForbiddenException();

      const role = await this.members.findRoleForShare(
        tx,
        actor.id,
        target.data,
      );
      if (!role) throw new NotFoundException();
      if (role !== 'owner') throw new ForbiddenException();

      return this.members.addUnlinkedMember(
        tx,
        target.data,
        parsed.data.displayName,
      );
    });
  }

  async listMembers(
    userId: string,
    familyId: unknown,
  ): Promise<FamilyMemberSummary[]> {
    const parsed = z.uuid().safeParse(familyId);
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
