import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import {
  familyInvitations as invites,
  familyMembers,
  users,
} from '../src/database/schema/families.js';
import { withService } from './fixtures/family-service.js';

const home = { name: '甲', displayName: '家长' };

it('returns the secret once and scopes active invitations to their family', () =>
  withService(async (db, families, _, service) => {
    const [owner] = await db.insert(users).values({}).returning();
    const { familyId, memberId } = await families.createFamily(owner.id, home);
    const other = await families.createFamily(owner.id, home);
    const create = () => service.createInvitation(owner.id, familyId);
    const list = () => service.listActiveInvitations(owner.id, familyId);
    const { token, invitationId, createdAt, expiresAt } = await create();
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(Date.parse(expiresAt) - Date.parse(createdAt)).toBe(86_400_000);
    const [row] = await db.select().from(invites);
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
    const { familyId } = await families.createFamily(owner.id, home);
    const { invitationId } = await service.createInvitation(owner.id, familyId);
    const denied = async (id: string, status: number) => {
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
    await denied(user.id, 403);
    await members.removeMember(owner.id, familyId, link.id);
    await denied(user.id, 404);
    await db
      .update(users)
      .set({ status: 'disabled' })
      .where(eq(users.id, owner.id));
    await denied(owner.id, 403);
  }));
