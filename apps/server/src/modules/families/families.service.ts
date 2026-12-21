import {
  familyIdSchema,
  type UserId,
  type FamilyId,
} from '@dayweave/contracts/identifiers';
import type { CreateFamilyResponse, FamilySummary } from '@dayweave/contracts';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { Database } from '../../database/database.provider.js';
import { UsersRepository } from '../users/users.repository.js';
import { FamiliesRepository } from './families.repository.js';
import { familyName, memberDisplayName } from './family-validation.js';

const familyInput = z.strictObject({
  name: familyName,
  displayName: memberDisplayName,
});

@Injectable()
export class FamiliesService {
  constructor(
    private readonly database: Database,
    private readonly users: UsersRepository,
    private readonly families: FamiliesRepository,
  ) {}

  listMyFamilies(userId: UserId): Promise<FamilySummary[]> {
    return this.queryFamilies(userId);
  }

  async getFamily(userId: UserId, familyId: unknown): Promise<FamilySummary> {
    const parsed = familyIdSchema.safeParse(familyId);
    if (!parsed.success) throw new BadRequestException();

    const [family] = await this.queryFamilies(userId, parsed.data);
    if (!family) throw new NotFoundException();
    return family;
  }

  private async queryFamilies(
    userId: UserId,
    familyId?: FamilyId,
  ): Promise<FamilySummary[]> {
    const result = await this.families.findForActiveUser(
      this.database.db,
      userId,
      familyId,
    );
    if (result === null) throw new ForbiddenException();
    return result;
  }

  async createFamily(
    userId: UserId,
    input: unknown,
  ): Promise<CreateFamilyResponse> {
    const parsed = familyInput.safeParse(input);
    if (!parsed.success) throw new BadRequestException();
    const { name, displayName } = parsed.data;

    return this.database.db.transaction(async (tx) => {
      const creator = await this.users.findActiveForShare(tx, userId);
      if (!creator) throw new ForbiddenException();

      const family = await this.families.create(tx, name);
      const owner = await this.families.addOwner(tx, {
        familyId: family.id,
        userId: creator.id,
        displayName,
      });
      return { familyId: family.id, memberId: owner.id };
    });
  }
}
