import assert from 'node:assert/strict';
import {
  acceptFamilyInvitationResponseSchema,
  createFamilyInvitationResponseSchema,
  createFamilyResponseSchema,
  familyInvitationSummarySchema,
  familyMemberSummarySchema,
  familySummarySchema,
} from '@dayweave/contracts';
import {
  users,
  families,
  familyMembers,
} from '../src/database/schema/families.js';
import { withService } from './fixtures/family-service.js';

it('validates actual family responses and rejects private fields in summaries', () =>
  withService(async (db, families, members, invitations) => {
    const [owner, guest] = await db.insert(users).values([{}, {}]).returning();
    assert(owner && guest);
    const created = await families.createFamily(owner.id, {
      name: '甲',
      displayName: '家长',
    });
    expect(createFamilyResponseSchema.parse(created)).toEqual(created);
    const { familyId } = created;
    const summary = await families.getFamily(owner.id, familyId);
    expect(familySummarySchema.parse(summary)).toEqual(summary);

    const invitation = await invitations.createInvitation(owner.id, familyId);
    expect(createFamilyInvitationResponseSchema.parse(invitation)).toEqual(
      invitation,
    );
    const [listed] = await invitations.listActiveInvitations(
      owner.id,
      familyId,
    );
    assert(listed);
    expect(familyInvitationSummarySchema.parse(listed)).toEqual(listed);
    expect(familyInvitationSummarySchema.safeParse(invitation).success).toBe(
      false,
    );

    const joined = await invitations.acceptInvitation(guest.id, {
      token: invitation.token,
      displayName: '家人',
    });
    expect(acceptFamilyInvitationResponseSchema.parse(joined)).toEqual(joined);
    const roster = await members.listMembers(guest.id, familyId);
    expect(familyMemberSummarySchema.array().parse(roster)).toEqual(roster);
    const [first] = roster;
    assert(first);
    expect(
      familyMemberSummarySchema.safeParse({ ...first, userId: owner.id })
        .success,
    ).toBe(false);
  }));

it('reads historical names without trimming or applying new write limits', () =>
  withService(async (db, service, members) => {
    const [owner] = await db.insert(users).values({}).returning();
    assert(owner);
    const name = ' ' + '家'.repeat(101) + ' ';
    const displayName = ' ' + '甲'.repeat(51) + ' ';
    const [family] = await db.insert(families).values({ name }).returning();
    assert(family);
    await db.insert(familyMembers).values({
      familyId: family.id,
      userId: owner.id,
      role: 'owner',
      displayName,
    });
    const summary = await service.getFamily(owner.id, family.id);
    expect(familySummarySchema.parse(summary)).toMatchObject({
      name,
      displayName,
    });
    const roster = await members.listMembers(owner.id, family.id);
    expect(familyMemberSummarySchema.array().parse(roster)).toMatchObject([
      { displayName },
    ]);
  }));
