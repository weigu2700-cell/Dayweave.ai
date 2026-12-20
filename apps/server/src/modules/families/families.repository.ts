import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { DatabaseTransaction } from '../../database/database.provider.js';
import {
  families,
  familyMembers,
  users,
} from '../../database/schema/families.js';
import { activeUser } from '../users/users.repository.js';

@Injectable()
export class FamiliesRepository {
  async create(tx: DatabaseTransaction, name: string) {
    const [family] = await tx
      .insert(families)
      .values({ name })
      .returning({ id: families.id });
    return family;
  }

  async addOwner(
    tx: DatabaseTransaction,
    owner: { familyId: string; userId: string; displayName: string },
  ) {
    const [member] = await tx
      .insert(familyMembers)
      .values({ ...owner, role: 'owner' })
      .returning({ id: familyMembers.id });
    return member;
  }

  async findRoleForActiveUser(
    db: NodePgDatabase,
    userId: string,
    familyId: string,
  ) {
    const rows = await db
      .select({ role: familyMembers.role })
      .from(familyMembers)
      .innerJoin(users, eq(users.id, familyMembers.userId))
      .where(and(activeUser(userId), eq(familyMembers.familyId, familyId)));
    return rows.at(0)?.role;
  }
}
