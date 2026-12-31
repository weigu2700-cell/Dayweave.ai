import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { userIdSchema } from '@dayweave/contracts/identifiers';
import { UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Database } from '../src/database/database.provider.js';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { users } from '../src/database/schema/families.js';
import { sessions } from '../src/database/schema/sessions.js';
import { SessionsModule } from '../src/modules/sessions/sessions.module.js';
import { SessionsService } from '../src/modules/sessions/sessions.service.js';
import { withFamilySchema } from './fixtures/family-schema.js';

function withSessions(
  run: (db: NodePgDatabase, service: SessionsService) => Promise<void>,
) {
  return withFamilySchema(async (db) => {
    const module = await Test.createTestingModule({ imports: [SessionsModule] })
      .overrideProvider(Database)
      .useValue({ db })
      .compile();

    try {
      await run(db, module.get(SessionsService));
    } finally {
      await module.close();
    }
  });
}

const denied = (operation: Promise<unknown>) =>
  expect(operation).rejects.toThrow(UnauthorizedException);

it('keeps independent seven-day sessions and only revokes the presented token', () =>
  withSessions(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    const { token, expiresAt } = await service.issue(user.id);
    const [row] = await db.select().from(sessions);
    assert(row);
    expect(row.tokenHash).toBe(
      createHash('sha256').update(token).digest('hex'),
    );
    expect(expiresAt.getTime() - row.createdAt.getTime()).toBe(7 * 86_400_000);
    const phone = await service.issue(user.id);
    expect(phone.token).not.toBe(token);
    expect(await service.restore(token)).toStrictEqual({
      userId: user.id,
      expiresAt,
    });
    await service.logout(token);
    await denied(service.restore(token));
    await denied(service.logout(token));
    expect(await service.restore(phone.token)).toStrictEqual({
      userId: user.id,
      expiresAt: phone.expiresAt,
    });
  }));

it('rejects missing, invalid and expired credentials without refreshing them', () =>
  withSessions(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    const { token } = await service.issue(user.id);

    for (const invalid of [undefined, { token }, '', 'a'.repeat(43)]) {
      await denied(service.restore(invalid));
      await denied(service.logout(invalid));
    }

    expect((await service.restore(token)).userId).toBe(user.id);
    await db.update(sessions).set({ expiresAt: sql`statement_timestamp()` });
    await denied(service.restore(token));
    await denied(service.logout(token));
    await denied(service.issue(userIdSchema.parse(randomUUID())));
    expect(await db.$count(sessions)).toBe(1);
  }));

it('revokes every device on disable, even after reactivation, without affecting other users', () =>
  withSessions(async (db, service) => {
    const [user, other] = await db.insert(users).values([{}, {}]).returning();
    assert(user && other);
    const first = await service.issue(user.id);
    const second = await service.issue(user.id);
    const separate = await service.issue(other.id);
    const setStatus = (status: 'active' | 'disabled') =>
      db.update(users).set({ status }).where(eq(users.id, user.id));

    await setStatus('disabled');
    await denied(service.issue(user.id));
    await denied(service.restore(first.token));
    await setStatus('active');
    await denied(service.restore(first.token));
    await denied(service.restore(second.token));
    expect((await service.restore(separate.token)).userId).toBe(other.id);
    const fresh = await service.issue(user.id);
    expect((await service.restore(fresh.token)).userId).toBe(user.id);
  }));

async function withPeer(
  db: NodePgDatabase,
  run: (
    peer: NodePgDatabase,
    waitForBlock: () => Promise<void>,
  ) => Promise<void>,
) {
  const {
    rows: [connection],
  } = await db.execute<{ schema: string; pid: number }>(
    sql`SELECT current_schema() AS schema, pg_backend_pid() AS pid`,
  );
  assert(connection);

  await withMigrationDatabase('test', async (peer) => {
    await peer.execute(
      sql`SET search_path TO ${sql.identifier(connection.schema)}`,
    );
    const waitForBlock = () =>
      vi.waitFor(async () => {
        const waiting = await peer.execute(sql`SELECT 1
        WHERE pg_backend_pid() = ANY(pg_blocking_pids(${connection.pid}))`);
        expect(waiting.rowCount).toBe(1);
      });
    await run(peer, waitForBlock);
  });
}

it('does not issue a session across a concurrent account disable', () =>
  withSessions(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);

    await withPeer(db, async (peer, waitForBlock) => {
      const { pending } = await peer.transaction(async (tx) => {
        await tx.update(users).set({ status: 'disabled' });
        const pending = Promise.allSettled([service.issue(user.id)]);
        await waitForBlock();
        return { pending };
      });

      expect(await pending).toMatchObject([
        { status: 'rejected', reason: expect.any(UnauthorizedException) },
      ]);
    });

    expect(await db.$count(sessions)).toBe(0);
  }));

it('revokes a session inserted while disabling waits for the account lock', () =>
  withFamilySchema(async (db) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);

    await withPeer(db, async (peer, waitForBlock) => {
      const { pending } = await peer.transaction(async (tx) => {
        await tx.select().from(users).for('share');
        const pending = db.update(users).set({ status: 'disabled' }).execute();
        await waitForBlock();
        await tx
          .insert(sessions)
          .values({ userId: user.id, tokenHash: 'a'.repeat(64) });
        return { pending };
      });

      await pending;
    });

    const revoked = await db.execute(
      sql`SELECT 1 FROM sessions WHERE revoked_at >= created_at`,
    );
    expect(revoked.rowCount).toBe(1);
  }));

it('rejects logout if the session expires while waiting for its row lock', () =>
  withSessions(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    const { token } = await service.issue(user.id);

    await withPeer(db, async (peer, waitForBlock) => {
      await db.update(sessions).set({
        expiresAt: sql`clock_timestamp() + interval '1 second'`,
      });

      const { pending } = await peer.transaction(async (tx) => {
        await tx.select().from(sessions).for('update');
        const pending = Promise.allSettled([service.logout(token)]);
        await waitForBlock();
        const active = await tx.execute(
          sql`SELECT 1 FROM sessions WHERE expires_at > clock_timestamp()`,
        );
        expect(active.rowCount).toBe(1);
        await tx.execute(sql`SELECT pg_sleep_until(expires_at) FROM sessions`);
        return { pending };
      });

      expect(await pending).toMatchObject([
        { status: 'rejected', reason: { status: 401 } },
      ]);
    });

    const [session] = await db.select().from(sessions);
    expect(session?.revokedAt).toBeNull();
  }));
