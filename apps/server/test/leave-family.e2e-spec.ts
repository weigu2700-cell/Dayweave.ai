import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { userIdSchema, type UserId } from '@dayweave/contracts/identifiers';
import { eq, sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { familyMembers, users } from '../src/database/schema/families.js';
import { withService } from './fixtures/family-service.js';

const home = { name: '甲', displayName: '家长' };

it('preserves history and requires a new invitation and membership after leaving', () =>
  withService(async (db, families, members, invites) => {
    const [owner, user] = await db.insert(users).values([{}, {}]).returning();
    assert(owner && user);
    const { familyId } = await families.createFamily(owner.id, home);
    const other = await families.createFamily(user.id, home);
    const issue = () => invites.createInvitation(owner.id, familyId);
    const join = (token: string) =>
      invites.acceptInvitation(user.id, { token, displayName: '乙' });
    const { memberId } = await join((await issue()).token);
    const old = await issue();
    const leave = () => members.leaveFamily(user.id, familyId, memberId);
    const history = () =>
      db.select().from(familyMembers).where(eq(familyMembers.id, memberId));
    const [before] = await history();
    assert(before);

    await leave();
    expect(await history()).toEqual([
      { ...before, removedAt: expect.any(Date) },
    ]);
    await expect(leave()).rejects.toMatchObject({ status: 404 });
    await expect(families.getFamily(user.id, familyId)).rejects.toMatchObject({
      status: 404,
    });
    await expect(members.listMembers(user.id, familyId)).rejects.toMatchObject({
      status: 404,
    });
    expect(await members.listMembers(owner.id, familyId)).toHaveLength(1);
    expect(await families.listMyFamilies(user.id)).toMatchObject([other]);

    await expect(join(old.token)).rejects.toMatchObject({ status: 404 });
    const current = await join((await issue()).token);
    expect(current.memberId).not.toBe(memberId);
    await expect(leave()).rejects.toMatchObject({ status: 404 });
    expect(await families.getFamily(user.id, familyId)).toMatchObject(current);
  }));

it('only permits an active account to leave its own regular membership', () =>
  withService(async (db, families, members, invites) => {
    const [owner, user, outsider] = await db
      .insert(users)
      .values([{}, {}, {}])
      .returning();
    assert(owner && user && outsider);
    const { familyId, memberId: ownerId } = await families.createFamily(
      owner.id,
      home,
    );
    const other = await families.createFamily(user.id, home);
    const child = await members.addUnlinkedMember(owner.id, familyId, {
      displayName: '孩子',
    });
    const { token } = await invites.createInvitation(owner.id, familyId);
    const { memberId } = await invites.acceptInvitation(user.id, {
      token,
      displayName: '乙',
    });
    const leave = (actor: UserId, id: unknown, family: unknown = familyId) =>
      members.leaveFamily(actor, family, id);
    await expect(leave(user.id, 'bad')).rejects.toMatchObject({ status: 400 });
    await expect(leave(user.id, memberId, 'bad')).rejects.toMatchObject({
      status: 400,
    });
    await expect(leave(owner.id, ownerId)).rejects.toMatchObject({
      status: 403,
    });

    for (const [actor, id] of [
      [user.id, ownerId],
      [user.id, child.memberId],
      [owner.id, memberId],
      [outsider.id, memberId],
      [user.id, other.memberId],
      [user.id, randomUUID()],
    ] as const) {
      await expect(leave(actor, id)).rejects.toMatchObject({ status: 404 });
    }

    await db
      .update(users)
      .set({ status: 'disabled' })
      .where(eq(users.id, user.id));

    for (const actor of [user.id, userIdSchema.parse(randomUUID())]) {
      await expect(leave(actor, memberId)).rejects.toMatchObject({
        status: 403,
      });
    }

    expect(await members.listMembers(owner.id, familyId)).toHaveLength(3);
  }));

it.each(['leave', 'remove'])(
  'serializes leaving against a concurrent %s on a second connection',
  (action) =>
    withService(async (db, families, members, invites) => {
      const [owner, user] = await db.insert(users).values([{}, {}]).returning();
      assert(owner && user);
      const { familyId } = await families.createFamily(owner.id, home);
      const { token } = await invites.createInvitation(owner.id, familyId);
      const { memberId } = await invites.acceptInvitation(user.id, {
        token,
        displayName: '乙',
      });

      await withService(async (other, _, second) => {
        const {
          rows: [session],
        } = await db.execute<{ name: string; pid: number }>(
          sql`select current_schema() as name, pg_backend_pid() as pid`,
        );
        assert(session);
        await other.execute(
          sql`set search_path to ${sql.identifier(session.name)}`,
        );
        const {
          rows: [peer],
        } = await other.execute<{ pid: number }>(
          sql`select pg_backend_pid() as pid`,
        );
        assert(peer);

        // 先锁住目标成员，等两个请求都被阻塞后再放行，避免串行执行也通过。
        await withMigrationDatabase('test', async (writer) => {
          const { pending } = await writer.transaction(async (tx) => {
            await tx.execute(sql`SELECT id FROM ${sql.identifier(session.name)}.family_members
              WHERE id = ${memberId} FOR UPDATE`);
            const pending = Promise.allSettled([
              members.leaveFamily(user.id, familyId, memberId),
              action === 'leave'
                ? second.leaveFamily(user.id, familyId, memberId)
                : second.removeMember(owner.id, familyId, memberId),
            ]);

            await vi.waitFor(async () => {
              const waiting = await tx.execute(sql`SELECT 1
                WHERE cardinality(pg_blocking_pids(${session.pid})) > 0
                  AND cardinality(pg_blocking_pids(${peer.pid})) > 0`);
              expect(waiting.rowCount).toBe(1);
            });

            return { pending };
          });

          const results = await pending;
          expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(
            1,
          );
          expect(results.find((r) => r.status === 'rejected')).toMatchObject({
            reason: { status: 404 },
          });
        });
      });

      expect(await members.listMembers(owner.id, familyId)).toHaveLength(1);
    }),
);
