import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { familyMembers, users } from '../src/database/schema/families.js';
import { withService } from './fixtures/family-service.js';

const home = { name: '甲', displayName: '家长' };

it('lists only the requested household, owner first, then by join time and ID', () =>
  withService(async (db, families, members) => {
    const [parent, child] = await db.insert(users).values([{}, {}]).returning();
    const { familyId, memberId } = await families.createFamily(parent.id, home);
    const other = await families.createFamily(child.id, {
      name: '乙',
      displayName: '爸爸',
    });
    // 最晚加入的普通成员使用最小 ID，验证加入时间优先于 ID。
    const ids = Array.from({ length: 3 }, () => randomUUID());
    const [linked, first, second] = ids.sort();
    const offline = {
      familyId,
      displayName: '孩子',
      role: 'member' as const,
      joinedAt: new Date(0),
    };
    await db.insert(familyMembers).values([
      { ...offline, id: second },
      { ...offline, id: first },
      { ...offline, id: linked, userId: child.id, joinedAt: new Date(1) },
    ]);
    const owner = { role: 'owner', hasAccount: true };
    const kid = { displayName: '孩子', role: 'member', hasAccount: false };
    const expected = [
      { ...owner, memberId, displayName: '家长' },
      { ...kid, memberId: first },
      { ...kid, memberId: second },
      { ...kid, memberId: linked, hasAccount: true },
    ];
    for (const id of [parent.id, child.id]) {
      expect(await members.listMembers(id, familyId)).toStrictEqual(expected);
    }
    expect(await members.listMembers(child.id, other.familyId)).toStrictEqual([
      { ...owner, memberId: other.memberId, displayName: '爸爸' },
    ]);
    await db
      .update(users)
      .set({ status: 'disabled' })
      .where(eq(users.id, child.id));
    expect(await members.listMembers(parent.id, familyId)).toStrictEqual(
      expected,
    );
    await expect(members.listMembers(child.id, familyId)).rejects.toThrow(
      ForbiddenException,
    );
  }));

it('denies access after removal and hides whether another family exists', () =>
  withService(async (db, families, members) => {
    const [owner, user] = await db.insert(users).values([{}, {}]).returning();
    const { familyId } = await families.createFamily(owner.id, home);
    await families.createFamily(user.id, home);
    const [link] = await db
      .insert(familyMembers)
      .values({
        familyId,
        userId: user.id,
        displayName: '家人',
        role: 'member',
      })
      .returning();
    expect(await members.listMembers(user.id, familyId)).toHaveLength(2);
    await db.delete(familyMembers).where(eq(familyMembers.id, link.id));
    const notFound = new NotFoundException().getResponse();
    for (const id of [familyId, randomUUID()]) {
      const denied = members.listMembers(user.id, id);
      await expect(denied).rejects.toHaveProperty('status', 404);
      await expect(denied).rejects.toHaveProperty('response', notFound);
    }
    await expect(members.listMembers(randomUUID(), familyId)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(members.listMembers(owner.id, 'invalid')).rejects.toThrow(
      BadRequestException,
    );
  }));
