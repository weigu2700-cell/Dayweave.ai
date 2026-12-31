import assert from 'node:assert/strict';
import { eq, sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { familyInvitations, users } from '../src/database/schema/families.js';
import { withService } from './fixtures/family-service.js';

it('refuses to revoke an invitation that expired while waiting for the row lock', () =>
  withService(async (db, families, _, invitations) => {
    const [owner] = await db.insert(users).values({}).returning();
    assert(owner);
    const { familyId } = await families.createFamily(owner.id, {
      name: '甲',
      displayName: '家长',
    });
    const { invitationId } = await invitations.createInvitation(
      owner.id,
      familyId,
    );
    const {
      rows: [caller],
    } = await db.execute<{ name: string; pid: number }>(
      sql`SELECT current_schema() AS name, pg_backend_pid() AS pid`,
    );
    assert(caller);

    await withMigrationDatabase('test', async (peer) => {
      await peer.execute(
        sql`SET search_path TO ${sql.identifier(caller.name)}`,
      );
      await db.update(familyInvitations).set({
        expiresAt: sql`clock_timestamp() + interval '1 second'`,
      });

      const { pending } = await peer.transaction(async (tx) => {
        await tx.select().from(familyInvitations).for('update');
        const pending = Promise.allSettled([
          invitations.revokeInvitation(owner.id, familyId, invitationId),
        ]);

        // 确认撤销请求在邀请仍有效时就已被阻塞，按数据库的到期时刻放行。
        await vi.waitFor(async () => {
          const waiting = await tx.execute(sql`
            SELECT 1 FROM family_invitations
            WHERE expires_at > clock_timestamp()
              AND pg_backend_pid() = ANY(pg_blocking_pids(${caller.pid}))
          `);
          expect(waiting.rowCount).toBe(1);
        });

        await tx.execute(
          sql`SELECT pg_sleep_until(expires_at) FROM family_invitations`,
        );
        return { pending };
      });

      expect(await pending).toMatchObject([
        { status: 'rejected', reason: { status: 404 } },
      ]);
    });

    const [invitation] = await db
      .select()
      .from(familyInvitations)
      .where(eq(familyInvitations.id, invitationId));
    expect(invitation?.revokedAt).toBeNull();
  }));
