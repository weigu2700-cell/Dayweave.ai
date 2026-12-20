import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { DatabaseTransaction } from '../../database/database.provider.js';
import { users } from '../../database/schema/families.js';

export const activeUser = (userId: string) =>
  and(eq(users.id, userId), eq(users.status, 'active'));

@Injectable()
export class UsersRepository {
  async isActive(db: NodePgDatabase, userId: string) {
    return (await db.$count(users, activeUser(userId))) === 1;
  }

  async findActiveForShare(tx: DatabaseTransaction, userId: string) {
    const rows = await tx
      .select({ id: users.id })
      .from(users)
      .where(activeUser(userId))
      .for('share');
    return rows.at(0);
  }
}
