import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { userIdSchema, type UserId } from '@dayweave/contracts/identifiers';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { familyMembers, users } from '../src/database/schema/families.js';
import { withService } from './fixtures/family-service.js';

const home = { name: '甲', displayName: '家长' };

it('allows only the active owner to remove another member in this family', () =>
  withService(async (db, families, members) => {
    const [owner, user, outsider] = await db
      .insert(users)
      .values([{}, {}, {}])
      .returning();
    assert(owner && user && outsider);
    const { familyId, memberId } = await families.createFamily(owner.id, home);
    const other = await families.createFamily(outsider.id, home);
    const child = await members.addUnlinkedMember(owner.id, familyId, {
      displayName: '孩子',
    });
    const [link] = await db
      .insert(familyMembers)
      .values({
        familyId,
        userId: user.id,
        role: 'member',
        displayName: '乙',
      })
      .returning();
    assert(link);
    const remove = (
      actor: UserId,
      target: unknown = child.memberId,
      family: unknown = familyId,
    ) => members.removeMember(actor, family, target);
    await expect(remove(owner.id, 'bad')).rejects.toThrow(BadRequestException);
    await expect(remove(owner.id, link.id, 'bad')).rejects.toThrow(
      BadRequestException,
    );

    for (const [actor, id] of [
      [owner.id, memberId],
      [user.id, link.id],
      [user.id, memberId],
      [user.id, child.memberId],
      [userIdSchema.parse(randomUUID()), child.memberId],
    ] as const) {
      await expect(remove(actor, id)).rejects.toThrow(ForbiddenException);
    }

    const missing = new NotFoundException().getResponse();

    for (const [actor, id] of [
      [outsider.id, child.memberId],
      [owner.id, other.memberId],
      [owner.id, randomUUID()],
    ] as const) {
      await expect(remove(actor, id)).rejects.toHaveProperty(
        'response',
        missing,
      );
    }

    await db
      .update(users)
      .set({ status: 'disabled' })
      .where(eq(users.id, owner.id));
    await expect(remove(owner.id)).rejects.toThrow(ForbiddenException);
    expect(await members.listMembers(user.id, familyId)).toHaveLength(3);
  }));
