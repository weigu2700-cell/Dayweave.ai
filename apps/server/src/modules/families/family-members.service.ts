import type { FamilyMemberSummary } from '@dayweave/contracts';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { Database } from '../../database/database.provider.js';
import { FamilyMembersRepository } from './family-members.repository.js';

@Injectable()
export class FamilyMembersService {
  constructor(
    private readonly database: Database,
    private readonly members: FamilyMembersRepository,
  ) {}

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
