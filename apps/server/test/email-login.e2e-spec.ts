import assert from 'node:assert/strict';
import { createHmac, generateKeySync } from 'node:crypto';
import { UnauthorizedException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { emailCodes } from '../src/database/schema/email-codes.js';
import { users } from '../src/database/schema/families.js';
import { EmailLoginRepository } from '../src/modules/auth/email-login.repository.js';
import { EmailLoginService } from '../src/modules/auth/email-login.service.js';
import { withFamilySchema } from './fixtures/family-schema.js';

const email = 'tester@example.test';

function mailbox(db: NodePgDatabase) {
  const key = generateKeySync('hmac', { length: 256 });
  const messages: { email: string; code: string }[] = [];
  const deliver = async (email: string, code: string) => {
    messages.push({ email, code });
  };
  const service = (db: NodePgDatabase) =>
    new EmailLoginService(new EmailLoginRepository(db), key, deliver);
  return { messages, login: service(db), service, key };
}

const denied = (attempt: Promise<unknown>) =>
  expect(attempt).rejects.toThrow(UnauthorizedException);

const ageCode = (db: NodePgDatabase, age: string) =>
  db
    .update(emailCodes)
    .set({ sentAt: sql`clock_timestamp() - ${age}::interval` });

it('normalizes the mailbox and only creates an account after verification', () =>
  withFamilySchema(async (db) => {
    const { login, messages, key } = mailbox(db);
    await expect(login.requestCode('invalid')).rejects.toMatchObject({
      status: 400,
    });
    await login.requestCode('  Tester@EXAMPLE.TEST ');
    await login.requestCode(email);
    expect(messages).toHaveLength(1);
    const [message] = messages;
    assert(message);
    expect(message.email).toBe(email);
    expect(message.code).toMatch(/^[0-9]{6}$/);
    const digest = createHmac('sha256', key)
      .update(`${email}\0${message.code}`)
      .digest('hex');
    expect(await db.select().from(emailCodes)).toMatchObject([{ digest }]);
    await denied(login.verify({ ...message, email: 'other@example.test' }));
    await denied(login.verify({ ...message, userId: 'other' }));
    expect(await db.$count(users)).toBe(0);
    const account = await login.verify({
      ...message,
      email: email.toUpperCase(),
    });
    await denied(login.verify(message));
    await ageCode(db, '60 seconds');
    await login.requestCode(email);
    expect(await login.verify(messages[1])).toEqual(account);
    expect(await db.select().from(users)).toMatchObject([
      { id: account.userId, email },
    ]);
  }));

it('invalidates replaced, exhausted and expired codes without creating users', () =>
  withFamilySchema(async (db) => {
    const { login, messages } = mailbox(db);
    await login.requestCode(email);
    await ageCode(db, '60 seconds');
    await login.requestCode(email);
    const [old, current] = messages;
    assert(old && current);
    for (let i = 0; i < 5; i++) await denied(login.verify(old));
    await denied(login.verify(current));
    const [row] = await db.select().from(emailCodes);
    expect(row?.failures).toBe(5);

    await ageCode(db, '60 seconds');
    await login.requestCode(email);
    expect(messages).toHaveLength(3);
    const [refreshed] = await db.select().from(emailCodes);
    expect(refreshed?.failures).toBe(0);
    await ageCode(db, '5 minutes');
    await denied(login.verify(messages[2]));
    expect(await db.$count(users)).toBe(0);
  }));

it('consumes a valid code for a disabled account without signing it in', () =>
  withFamilySchema(async (db) => {
    await db.insert(users).values({ email, status: 'disabled' });
    const { login, messages } = mailbox(db);
    await login.requestCode(email);
    assert(messages[0]);
    await denied(login.verify(messages[0]));
    await db.update(users).set({ status: 'active' });
    await denied(login.verify(messages[0]));
    expect(await db.$count(users)).toBe(1);
  }));

it('rolls back consumption if first account creation fails', () =>
  withFamilySchema(async (db) => {
    const { login, messages } = mailbox(db);
    await login.requestCode(email);
    await db.execute(
      sql`ALTER TABLE users ADD CONSTRAINT reject_email CHECK (email IS NULL)`,
    );
    await expect(login.verify(messages[0])).rejects.toMatchObject({
      cause: { constraint: 'reject_email' },
    });
    await db.execute(sql`ALTER TABLE users DROP CONSTRAINT reject_email`);
    await login.verify(messages[0]);
    expect(await db.$count(users)).toBe(1);
  }));

it('rejects a code expiring under lock and allows only one consumer after resend', () =>
  withFamilySchema(async (db) => {
    const { login, messages, service } = mailbox(db);
    const {
      rows: [schema],
    } = await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    );
    assert(schema);
    await withMigrationDatabase('test', async (peer) => {
      await peer.execute(
        sql`SET search_path TO ${sql.identifier(schema.name)}`,
      );
      const clients = [login, service(peer)];
      await Promise.all(clients.map((login) => login.requestCode(email)));
      expect(messages).toHaveLength(1);
      // 在有效期内锁住验证码，确认验证请求确实等待，再跨过到期时刻释放。
      await ageCode(db, '299 seconds');
      const { pending } = await peer.transaction(async (tx) => {
        await tx.select().from(emailCodes).for('update');
        const pending = Promise.allSettled([login.verify(messages[0])]);
        await vi.waitFor(async () => {
          const blocked = await tx.execute(sql`SELECT 1 FROM email_codes
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${schema.pid}))
              AND sent_at + interval '5 minutes' > clock_timestamp()`);
          expect(blocked.rowCount).toBe(1);
        });
        await tx.execute(
          sql`SELECT pg_sleep_until(sent_at + interval '5 minutes') FROM email_codes`,
        );
        return { pending };
      });
      expect(await pending).toMatchObject([
        { status: 'rejected', reason: { status: 401 } },
      ]);
      expect(await db.$count(users)).toBe(0);
      expect(await db.select().from(emailCodes)).toMatchObject([
        { usedAt: null },
      ]);

      await login.requestCode(email);
      expect(messages).toHaveLength(2);
      const attempts = await Promise.allSettled(
        clients.map((client) => client.verify(messages[1])),
      );
      expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(attempts.find((r) => r.status === 'rejected')).toMatchObject({
        reason: { status: 401 },
      });
      expect(await db.$count(users)).toBe(1);
    });
  }));
