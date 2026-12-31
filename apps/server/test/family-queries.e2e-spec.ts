import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { userIdSchema } from '@dayweave/contracts/identifiers';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { familyMembers, users } from '../src/database/schema/families.js';
import { withService } from './fixtures/family-service.js';

const home = { name: '甲', displayName: '爸爸' };
const otherHome = { name: '乙', displayName: '妈妈' };

it('returns only the caller’s summaries with family-specific roles and names', () =>
  withService(async (db, service, members) => {
    const [user, other] = await db
      .insert(users)
      .values([{ nickname: '小李' }, {}])
      .returning();
    assert(user && other);
    const a = await service.createFamily(user.id, home);
    const b = await service.createFamily(other.id, otherHome);
    const [member] = await db
      .insert(familyMembers)
      .values([
        {
          familyId: b.familyId,
          userId: user.id,
          displayName: '儿子',
          role: 'member',
          joinedAt: new Date(0),
        },
        { familyId: a.familyId, displayName: '孩子', role: 'member' },
      ])
      .returning();
    assert(member);
    const owner = { ...a, ...home, role: 'owner' };
    const child = {
      familyId: b.familyId,
      memberId: member.id,
      name: '乙',
      displayName: '儿子',
      role: 'member',
    };
    expect(await service.listMyFamilies(user.id)).toStrictEqual([owner, child]);
    expect(await service.getFamily(user.id, a.familyId)).toStrictEqual(owner);
    expect(await service.getFamily(user.id, b.familyId)).toStrictEqual(child);
    expect(await service.listMyFamilies(other.id)).toStrictEqual([
      { ...b, ...otherHome, role: 'owner' },
    ]);
    const notFound = new NotFoundException().getResponse();

    for (const id of [a.familyId, randomUUID()]) {
      const denied = service.getFamily(other.id, id);
      await expect(denied).rejects.toHaveProperty('status', 404);
      await expect(denied).rejects.toHaveProperty('response', notFound);
    }

    await members.removeMember(other.id, b.familyId, member.id);
    expect(await service.listMyFamilies(user.id)).toStrictEqual([owner]);
    await expect(service.getFamily(user.id, b.familyId)).rejects.toThrow(
      NotFoundException,
    );
  }));

it('distinguishes an empty list from a disabled or missing account', () =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    expect(await service.listMyFamilies(user.id)).toStrictEqual([]);
    const { familyId } = await service.createFamily(user.id, home);

    for (const invalid of [undefined, 'invalid']) {
      await expect(service.getFamily(user.id, invalid)).rejects.toThrow(
        BadRequestException,
      );
    }

    await db
      .update(users)
      .set({ status: 'disabled' })
      .where(eq(users.id, user.id));

    for (const id of [user.id, userIdSchema.parse(randomUUID())]) {
      await expect(service.listMyFamilies(id)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.getFamily(id, familyId)).rejects.toThrow(
        ForbiddenException,
      );
    }
  }));

it('breaks joined-at ties by ascending family ID', () =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    const a = await service.createFamily(user.id, home);
    const b = await service.createFamily(user.id, otherHome);
    await db.update(familyMembers).set({ joinedAt: new Date(0) });
    const list = await service.listMyFamilies(user.id);
    expect(list.map((f) => f.familyId)).toEqual(
      [a.familyId, b.familyId].sort(),
    );
  }));
