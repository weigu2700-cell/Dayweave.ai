import { Injectable } from '@nestjs/common';
import { and, eq, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { DatabaseTransaction } from '../../database/database.provider.js';
import { users } from '../../database/schema/families.js';

export const activeUser = (userId: string): SQL | undefined =>
  and(eq(users.id, userId), eq(users.status, 'active'));

@Injectable()
export class UsersRepository {
  async isActive(db: NodePgDatabase, userId: string): Promise<boolean> {
    return (await db.$count(users, activeUser(userId))) === 1;
  }

  async findActiveForShare(
    tx: DatabaseTransaction,
    userId: string,
  ): Promise<{ id: string } | undefined> {
    const rows = await tx
      .select({ id: users.id })
      .from(users)
      .where(activeUser(userId))
      .for('share');
    return rows.at(0);
  }
}
