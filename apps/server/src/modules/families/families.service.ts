import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { z } from 'zod';
import { Database } from '../../database/database.provider.js';
import {
  families,
  familyMembers,
  users,
} from '../../database/schema/families.js';
import { activeUser } from '../users/account-access.js';

const familyInput = z.strictObject({
  name: z.string().trim().min(1),
  displayName: z.string().trim().min(1),
});

@Injectable()
export class FamiliesService {
  constructor(private readonly database: Database) {}

  async createFamily(userId: string, input: unknown) {
    const parsed = familyInput.safeParse(input);
    if (!parsed.success) throw new BadRequestException();
    const { name, displayName } = parsed.data;

    return this.database.db.transaction(async (tx) => {
      const [creator] = await tx
        .select({ id: users.id })
        .from(users)
        .where(activeUser(userId))
        .for('share');
      if (!creator) throw new ForbiddenException();

      const [family] = await tx
        .insert(families)
        .values({ name })
        .returning({ id: families.id });
      const [owner] = await tx
        .insert(familyMembers)
        .values({
          familyId: family.id,
          userId: creator.id,
          role: 'owner',
          displayName,
        })
        .returning({ id: familyMembers.id });
      return { familyId: family.id, memberId: owner.id };
    });
  }
}
