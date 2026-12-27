import type { UserId } from '@dayweave/contracts/identifiers';
import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { Database } from '../../database/database.provider.js';
import { users } from '../../database/schema/families.js';
import { sessions } from '../../database/schema/sessions.js';
import { DrizzleUsersRepository } from '../users/users.repository.js';

const validSession = (tokenHash: string) =>
  and(
    eq(sessions.tokenHash, tokenHash),
    isNull(sessions.revokedAt),
    gt(sessions.expiresAt, sql`statement_timestamp()`),
  );

@Injectable()
export class SessionsRepository {
  constructor(private readonly database: Database) {}

  async create(userId: UserId, tokenHash: string) {
    return this.database.db.transaction(async (tx) => {
      // 持锁到写入提交，确保并发停用也能撤销这次签发的会话。
      const user = await new DrizzleUsersRepository(tx).findActiveForShare(
        userId,
      );
      if (!user) return undefined;

      const [created] = await tx
        .insert(sessions)
        .values({ userId, tokenHash })
        .returning({ expiresAt: sessions.expiresAt });
      return created;
    });
  }

  async findActive(tokenHash: string) {
    const [session] = await this.database.db
      .select({ userId: sessions.userId, expiresAt: sessions.expiresAt })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(validSession(tokenHash), eq(users.status, 'active')));
    return session;
  }

  async revoke(tokenHash: string): Promise<boolean> {
    const result = await this.database.db
      .update(sessions)
      .set({ revokedAt: sql`statement_timestamp()` })
      .where(validSession(tokenHash));
    return result.rowCount === 1;
  }
}
