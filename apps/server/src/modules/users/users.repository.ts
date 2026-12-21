import type { UserId } from '@dayweave/contracts/identifiers';
import { and, eq, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { users } from '../../database/schema/families.js';

export const activeUser = (userId: UserId): SQL | undefined =>
  and(eq(users.id, userId), eq(users.status, 'active'));

export class DrizzleUsersRepository {
  constructor(private readonly db: NodePgDatabase) {}

  async findActiveForShare(
    userId: UserId,
  ): Promise<{ id: UserId } | undefined> {
    const rows = await this.db
      .select({ id: users.id })
      .from(users)
      .where(activeUser(userId))
      .for('share');
    return rows.at(0);
  }
}
