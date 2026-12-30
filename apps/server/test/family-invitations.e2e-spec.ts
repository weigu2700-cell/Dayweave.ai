import assert from 'node:assert/strict';
import { type UserId } from '@dayweave/contracts/identifiers';
import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import {
  familyInvitations as invites,
  familyMembers,
  users,
} from '../src/database/schema/families.js';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { withService } from './fixtures/family-service.js';

const home = { name: '甲', displayName: '家长' };

it('returns the secret once and scopes active invitations to their family', () =>
  withService(async (db, families, _, service) => {
    const [owner] = await db.insert(users).values({}).returning();
    assert(owner);
    const { familyId, memberId } = await families.createFamily(owner.id, home);
    const other = await families.createFamily(owner.id, home);
    const create = () => service.createInvitation(owner.id, familyId);
    const list = () => service.listActiveInvitations(owner.id, familyId);
    const { token, invitationId, createdAt, expiresAt } = await create();
    expectTypeOf(invitationId).not.toExtend<typeof memberId>();
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(Date.parse(expiresAt) - Date.parse(createdAt)).toBe(86_400_000);
    const [row] = await db.select().from(invites);
    assert(row);
    expect(row.createdByMemberId).toBe(memberId);
    const digest = createHash('sha256').update(token).digest('hex');
    expect(row.tokenHash).toBe(digest);

    const expired = await create();
    const used = await create();
    await db
      .update(invites)
      .set({ expiresAt: new Date(0) })
      .where(eq(invites.id, expired.invitationId));
    await db
      .update(invites)
      .set({ acceptedAt: new Date(), acceptedByMemberId: memberId })
      .where(eq(invites.id, used.invitationId));
    await service.createInvitation(owner.id, other.familyId);
    expect(await list()).toEqual([{ invitationId, createdAt, expiresAt }]);

    const revoke = (id: string, family = familyId) =>
      service.revokeInvitation(owner.id, family, id);
    await expect(revoke('bad')).rejects.toMatchObject({ status: 400 });
    const crossFamily = revoke(invitationId, other.familyId);
    await expect(crossFamily).rejects.toMatchObject({ status: 404 });
    await revoke(invitationId);
    expect(await list()).toEqual([]);

    for (const id of [invitationId, expired.invitationId, used.invitationId]) {
      await expect(revoke(id)).rejects.toMatchObject({ status: 404 });
    }
  }));

it('requires an active owner for all invitation operations', () =>
  withService(async (db, families, members, service) => {
    const [owner, user] = await db.insert(users).values([{}, {}]).returning();
    assert(owner && user);
    const { familyId } = await families.createFamily(owner.id, home);
    const { invitationId } = await service.createInvitation(owner.id, familyId);

    const denied = async (id: UserId, status: number) => {
      const rejected = (action: Promise<unknown>) =>
        expect(action).rejects.toMatchObject({ status });
      await rejected(service.createInvitation(id, familyId));
      await rejected(service.listActiveInvitations(id, familyId));
      await rejected(service.revokeInvitation(id, familyId, invitationId));
    };

    await denied(user.id, 404);
    const [link] = await db
      .insert(familyMembers)
      .values({ familyId, userId: user.id, role: 'member', displayName: '乙' })
      .returning();
    assert(link);
    await denied(user.id, 403);
    await members.removeMember(owner.id, familyId, link.id);
    await denied(user.id, 404);
    await db
      .update(users)
      .set({ status: 'disabled' })
      .where(eq(users.id, owner.id));
    await denied(owner.id, 403);
  }));

const input = (token: string) => ({ token, displayName: ' 小李 ' });

it('joins once without claiming a namesake and needs a new invitation after removal', () =>
  withService(async (db, families, members, service) => {
    const [owner, user] = await db.insert(users).values([{}, {}]).returning();
    assert(owner && user);
    const { familyId } = await families.createFamily(owner.id, home);
    await families.createFamily(user.id, home);
    await members.addUnlinkedMember(owner.id, familyId, {
      displayName: '小李',
    });
    const create = () => service.createInvitation(owner.id, familyId);
    const join = (token: string) =>
      service.acceptInvitation(user.id, input(token));
    const { token } = await create();
    const first = await join(token);
    expect(await families.getFamily(user.id, familyId)).toMatchObject({
      ...first,
      role: 'member',
      displayName: '小李',
    });
    const [used] = await db.select().from(invites);
    assert(used);
    expect(first).toEqual({ familyId, memberId: used.acceptedByMemberId });
    await expect(join(token)).rejects.toMatchObject({ status: 404 });
    const old = await create();
    await expect(join(old.token)).rejects.toMatchObject({ status: 409 });
    await members.removeMember(owner.id, familyId, first.memberId);
    await expect(join(old.token)).rejects.toMatchObject({ status: 404 });
    await db.execute(sql`
      UPDATE family_invitations i SET created_at = m.removed_at
      FROM family_members m
      WHERE m.id = ${first.memberId} AND i.id = ${old.invitationId}
    `);
    await expect(join(old.token)).rejects.toMatchObject({ status: 404 });
    const pending = await service.listActiveInvitations(owner.id, familyId);
    expect(pending).toHaveLength(1);
    expect(await db.select().from(familyMembers)).toHaveLength(4);
    const next = await join((await create()).token);
    expect(next.memberId).not.toBe(first.memberId);
    const roster = await members.listMembers(user.id, familyId);
    expect(roster.map((m) => m.hasAccount)).toEqual([true, false, true]);
  }));

it('rechecks both accounts and the original owner before consuming an invitation', () =>
  withService(async (db, families, _, service) => {
    const [owner, user] = await db.insert(users).values([{}, {}]).returning();
    assert(owner && user);
    const { familyId } = await families.createFamily(owner.id, home);
    const issue = () => service.createInvitation(owner.id, familyId);
    const invite = await issue();
    const accept = (data: unknown) => service.acceptInvitation(user.id, data);
    const valid = input(invite.token);
    const bad = (data: unknown) =>
      expect(accept(data)).rejects.toMatchObject({ status: 400 });
    await bad({ ...valid, displayName: ' ' });
    await bad(input('bad'));
    await bad({ ...valid, role: 'owner' });
    await bad({ ...valid, familyId });
    const disable = (id: UserId) =>
      db.update(users).set({ status: 'disabled' }).where(eq(users.id, id));
    await disable(user.id);
    await expect(accept(valid)).rejects.toMatchObject({ status: 403 });
    await db.update(users).set({ status: 'active' });
    await disable(owner.id);
    await expect(accept(valid)).rejects.toMatchObject({ status: 404 });
    await db.update(users).set({ status: 'active' });
    await db.update(familyMembers).set({ role: 'member' });
    await expect(accept(valid)).rejects.toMatchObject({ status: 404 });
    await db.update(familyMembers).set({ role: 'owner' });
    const revoked = await issue();
    await service.revokeInvitation(owner.id, familyId, revoked.invitationId);
    const unavailable = (token: string) =>
      expect(accept(input(token))).rejects.toMatchObject({ status: 404 });
    await unavailable(revoked.token);
    const expired = await issue();
    await db
      .update(invites)
      .set({ expiresAt: new Date(0) })
      .where(eq(invites.id, expired.invitationId));
    await unavailable(expired.token);
    await unavailable('a'.repeat(43));
    await expect(accept(valid)).resolves.toMatchObject({ familyId });
  }));

it('serializes competing accepts and revocation across two connections', () =>
  withService(async (db, families, _, a) => {
    const [owner, one, two, three, four] = await db
      .insert(users)
      .values([{}, {}, {}, {}, {}])
      .returning();
    assert(owner && one && two && three && four);
    const { familyId } = await families.createFamily(owner.id, home);
    const issue = () => a.createInvitation(owner.id, familyId);

    const race = async (
      left: Promise<unknown>,
      right: Promise<unknown>,
      status: number,
    ) => {
      const results = await Promise.allSettled([left, right]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const failure = results.find((r) => r.status === 'rejected');
      expect(failure).toMatchObject({ reason: { status } });
    };

    await withService(async (other, _f, _m, b) => {
      const { rows } = await db.execute<{ name: string }>(
        sql`select current_schema() as name`,
      );
      assert(rows[0]);
      await other.execute(
        sql`set search_path to ${sql.identifier(rows[0].name)}`,
      );
      const same = input((await issue()).token);
      await race(
        a.acceptInvitation(one.id, same),
        b.acceptInvitation(two.id, same),
        404,
      );
      const x = input((await issue()).token);
      const y = input((await issue()).token);
      await race(
        a.acceptInvitation(three.id, x),
        b.acceptInvitation(three.id, y),
        409,
      );
      const last = await issue();
      await race(
        a.acceptInvitation(four.id, input(last.token)),
        b.revokeInvitation(owner.id, familyId, last.invitationId),
        404,
      );
    });

    expect(await a.listActiveInvitations(owner.id, familyId)).toHaveLength(1);
  }));

it('rejects a pre-leave invitation blocked by an uncommitted leave', () =>
  withService(async (db, families, _, service) => {
    const [owner, leaver, other] = await db
      .insert(users)
      .values([{}, {}, {}])
      .returning();
    assert(owner && leaver && other);
    const { familyId } = await families.createFamily(owner.id, home);
    const issue = () => service.createInvitation(owner.id, familyId);
    const join = (id: UserId, token: string) =>
      service.acceptInvitation(id, input(token));
    const { memberId } = await join(leaver.id, (await issue()).token);
    const old = await issue();
    const {
      rows: [session],
    } = await db.execute<{ name: string; pid: number }>(
      sql`select current_schema() as name, pg_backend_pid() as pid`,
    );
    assert(session);

    // 退出未提交时真实连接会在成员唯一索引上等待，提交后旧邀请必须失效。
    await withMigrationDatabase('test', async (writer) => {
      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`UPDATE ${sql.identifier(session.name)}.family_members
          SET removed_at = statement_timestamp() WHERE id = ${memberId}`);
        const pending = Promise.allSettled([join(leaver.id, old.token)]);

        await vi.waitFor(async () => {
          const waiting = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${session.pid}))`);
          expect(waiting.rowCount).toBe(1);
        });

        return { pending };
      });

      const [failed] = await pending;
      expect(failed).toMatchObject({
        status: 'rejected',
        reason: { status: 404 },
      });
    });

    expect(await db.$count(familyMembers)).toBe(2);
    expect(await service.listActiveInvitations(owner.id, familyId)).toHaveLength(
      1,
    );
    await expect(join(other.id, old.token)).resolves.toMatchObject({ familyId });
    expect(await db.$count(familyMembers)).toBe(3);
    expect(await service.listActiveInvitations(owner.id, familyId)).toEqual([]);
  }));
