import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { userIdSchema, memberIdSchema } from '@dayweave/contracts/identifiers';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { familyMembers, users } from '../src/database/schema/families.js';
import { DrizzleFamiliesRepository } from '../src/modules/families/families.repository.js';
import { withService } from './fixtures/family-service.js';

const home = { name: '甲', displayName: '家长' };

it('lists only the requested household, owner first, then by join time and ID', () =>
  withService(async (db, families, members) => {
    const [parent, child] = await db.insert(users).values([{}, {}]).returning();
    assert(parent && child);
    const { familyId, memberId } = await families.createFamily(parent.id, home);
    const other = await families.createFamily(child.id, {
      name: '乙',
      displayName: '爸爸',
    });
    // 最晚加入的普通成员使用最小 ID，验证加入时间优先于 ID。
    const ids = Array.from({ length: 3 }, () =>
      memberIdSchema.parse(randomUUID()),
    );
    const [linked, first, second] = ids.sort();
    assert(linked && first && second);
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
    await members.removeMember(parent.id, familyId, linked);
    await members.removeMember(parent.id, familyId, first);
    expect(await members.listMembers(parent.id, familyId)).toStrictEqual([
      expected[0],
      expected[2],
    ]);
  }));

it('denies access after removal and hides whether another family exists', () =>
  withService(async (db, families, members) => {
    const [owner, user] = await db.insert(users).values([{}, {}]).returning();
    assert(owner && user);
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
    assert(link);
    expect(await members.listMembers(user.id, familyId)).toHaveLength(2);
    await members.removeMember(owner.id, familyId, link.id);
    const roles = new DrizzleFamiliesRepository(db);
    expect(
      await roles.findRoleForActiveUser(user.id, familyId),
    ).toBeUndefined();
    const notFound = new NotFoundException().getResponse();
    for (const id of [familyId, randomUUID()]) {
      const denied = members.listMembers(user.id, id);
      await expect(denied).rejects.toHaveProperty('status', 404);
      await expect(denied).rejects.toHaveProperty('response', notFound);
    }
    await expect(
      members.listMembers(userIdSchema.parse(randomUUID()), familyId),
    ).rejects.toThrow(ForbiddenException);
    await expect(members.listMembers(owner.id, 'invalid')).rejects.toThrow(
      BadRequestException,
    );
    const newName = { displayName: '新称呼' };
    await expect(
      members.addUnlinkedMember(user.id, familyId, newName),
    ).rejects.toThrow(NotFoundException);
    await expect(
      members.updateDisplayName(user.id, familyId, link.id, newName),
    ).rejects.toThrow(NotFoundException);
    const [saved] = await db
      .select()
      .from(familyMembers)
      .where(eq(familyMembers.id, link.id));
    expect(saved).toStrictEqual({ ...link, removedAt: expect.any(Date) });
    const [fresh] = await db
      .insert(familyMembers)
      .values({
        familyId,
        userId: user.id,
        displayName: '新称呼',
        role: 'member',
      })
      .returning();
    assert(fresh);
    expect(fresh.id).not.toBe(link.id);
    expect(await members.listMembers(user.id, familyId)).toHaveLength(2);
    await expect(
      members.removeMember(owner.id, familyId, link.id),
    ).rejects.toThrow(NotFoundException);
    const current = await families.getFamily(user.id, familyId);
    expect(current.memberId).toBe(fresh.id);
  }));
