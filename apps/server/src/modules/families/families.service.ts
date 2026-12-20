import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { z } from 'zod';
import { Database } from '../../database/database.provider.js';
import { UsersRepository } from '../users/users.repository.js';
import { FamiliesRepository } from './families.repository.js';

const familyInput = z.strictObject({
  name: z.string().trim().min(1),
  displayName: z.string().trim().min(1),
});

@Injectable()
export class FamiliesService {
  constructor(
    private readonly database: Database,
    private readonly users: UsersRepository,
    private readonly families: FamiliesRepository,
  ) {}

  async createFamily(userId: string, input: unknown) {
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
