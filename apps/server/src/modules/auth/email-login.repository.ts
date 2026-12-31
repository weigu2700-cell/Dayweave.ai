import { and, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { emailCodes } from '../../database/schema/email-codes.js';
import { users } from '../../database/schema/families.js';
import { insertSessionForLockedUser } from '../sessions/sessions.repository.js';

export class EmailLoginRepository {
  constructor(private readonly db: NodePgDatabase) {}

  async previousDigest(email: string) {
    const [row] = await this.db
      .select()
      .from(emailCodes)
      .where(eq(emailCodes.email, email));
    return row?.digest;
  }

  async issue(email: string, digest: string): Promise<boolean> {
    // 唯一键串行化同一邮箱的并发请求，只有实际写入的请求可以投递。
    const result = await this.db.execute(sql`
      INSERT INTO email_codes (email, digest) VALUES (${email}, ${digest})
      ON CONFLICT (email) DO UPDATE
      SET digest = excluded.digest, sent_at = clock_timestamp(), failures = 0, used_at = NULL
      WHERE email_codes.sent_at <= statement_timestamp() - interval '60 seconds'
    `);
    return result.rowCount === 1;
  }

  async signIn(email: string, digest: string, tokenHash: string) {
    return this.db.transaction(async (tx) => {
      // 等待行锁时可能过期，取得锁后再由下一条语句判断有效期。
      const locked = await tx.execute(sql`
        SELECT 1 FROM email_codes WHERE email = ${email} FOR UPDATE
      `);

      if (!locked.rowCount) {
        return undefined;
      }

      const attempt = await tx.execute<{ verified: boolean }>(sql`
        UPDATE email_codes
        SET used_at = CASE WHEN digest = ${digest} THEN statement_timestamp() END,
            failures = CASE WHEN digest = ${digest} THEN failures ELSE failures + 1 END
        WHERE email = ${email} AND used_at IS NULL AND failures < 5
          AND sent_at > statement_timestamp() - interval '5 minutes'
        RETURNING used_at IS NOT NULL AS verified
      `);

      if (!attempt.rows[0]?.verified) {
        return undefined;
      }

      await tx
        .insert(users)
        .values({ email })
        .onConflictDoNothing({ target: users.email });
      const [account] = await tx
        .select({ userId: users.id })
        .from(users)
        .where(and(eq(users.email, email), eq(users.status, 'active')))
        .for('share');

      if (!account) {
        return undefined;
      }

      return insertSessionForLockedUser(tx, account.userId, tokenHash);
    });
  }
}
