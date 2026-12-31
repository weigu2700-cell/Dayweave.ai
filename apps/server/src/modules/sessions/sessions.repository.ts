import type { UserId } from '@dayweave/contracts/identifiers';
import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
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

// 两条签发路径都先锁定启用账号，再用同一事务写入会话。
export async function insertSessionForLockedUser(
  tx: NodePgDatabase,
  userId: UserId,
  tokenHash: string,
) {
  const [created] = await tx
    .insert(sessions)
    .values({ userId, tokenHash })
    .returning({ expiresAt: sessions.expiresAt });

  if (!created) {
    throw new Error('会话写入失败');
  }

  return created;
}

@Injectable()
export class SessionsRepository {
  constructor(private readonly database: Database) {}

  async create(userId: UserId, tokenHash: string) {
    return this.database.db.transaction(async (tx) => {
      // 持锁到写入提交，确保并发停用也能撤销这次签发的会话。
      const user = await new DrizzleUsersRepository(tx).findActiveForShare(
        userId,
      );

      if (!user) {
        return undefined;
      }

      return insertSessionForLockedUser(tx, userId, tokenHash);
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
    return this.database.db.transaction(async (tx) => {
      // 行锁等待可能跨过到期时间，更新时用新语句的数据库时间复查。
      const [locked] = await tx
        .select({ expiresAt: sessions.expiresAt })
        .from(sessions)
        .where(validSession(tokenHash))
        .for('update');

      if (!locked) {
        return false;
      }

      const result = await tx
        .update(sessions)
        .set({ revokedAt: sql`statement_timestamp()` })
        .where(validSession(tokenHash));
      return result.rowCount === 1;
    });
  }
}
