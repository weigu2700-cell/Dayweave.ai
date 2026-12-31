import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { userIdSchema } from '@dayweave/contracts/identifiers';
import type { FamilyRole } from '@dayweave/contracts';
import { eq, sql } from 'drizzle-orm';
import {
  families,
  familyMembers,
  users,
} from '../src/database/schema/families.js';
import { DrizzleFamiliesRepository } from '../src/modules/families/core/families.repository.js';
import { DrizzleUsersRepository } from '../src/modules/users/users.repository.js';
import { withFamilySchema } from './fixtures/family-schema.js';

it('denies access across families after disabling an account but retains memberships', () =>
  withFamilySchema(async (db) => {
    const accounts = new DrizzleUsersRepository(db);
    const memberships = new DrizzleFamiliesRepository(db);
    const profile = {
      nickname: '小李',
      avatarUrl: 'https://example.org/a.jpg',
    };
    const [user, other] = await db
      .insert(users)
      .values([{ ...profile, updatedAt: new Date(0) }, {}])
      .returning();
    assert(user && other);
    expect(user.status).toBe('active');
    expect(other.createdAt).toEqual(other.updatedAt);
    const [a, b] = await db
      .insert(families)
      .values([{ name: '甲' }, { name: '乙' }])
      .returning();
    assert(a && b);
    const rows = await db
      .insert(familyMembers)
      .values([
        { familyId: a.id, userId: user.id, displayName: '家长', role: 'owner' },
        { familyId: b.id, userId: other.id, displayName: '爸', role: 'owner' },
        { familyId: b.id, userId: user.id, displayName: '姐', role: 'member' },
        { familyId: a.id, displayName: '小明', role: 'member' },
        { familyId: a.id, displayName: '小红', role: 'member' },
      ])
      .returning();
    expect(rows).toHaveLength(5);
    assert(rows[0]);
    expectTypeOf(user.id).not.toExtend<typeof a.id>();
    expectTypeOf(rows[0].id).not.toExtend<typeof user.id>();
    expectTypeOf(rows[0].role).toEqualTypeOf<FamilyRole>();
    expect(rows.filter((row) => row.userId === null)).toHaveLength(2);
    expect(rows[0].joinedAt).toBeInstanceOf(Date);
    expect(await accounts.findActiveForShare(user.id)).toEqual({ id: user.id });
    expect(await memberships.findForActiveUser(user.id, a.id)).toMatchObject([
      { role: 'owner' },
    ]);
    expect(await memberships.findForActiveUser(user.id, b.id)).toMatchObject([
      { role: 'member' },
    ]);
    expect(await memberships.findForActiveUser(other.id, a.id)).toEqual([]);

    const [disabled] = await db
      .update(users)
      .set({ status: 'disabled' })
      .where(eq(users.id, user.id))
      .returning();
    assert(disabled);
    expect(disabled).toMatchObject({ ...profile, createdAt: user.createdAt });
    expect(disabled.updatedAt.getTime()).toBeGreaterThan(0);
    expect(await accounts.findActiveForShare(user.id)).toBeUndefined();
    expect(await memberships.findForActiveUser(user.id, a.id)).toBeNull();
    expect(await memberships.findForActiveUser(user.id, b.id)).toBeNull();
    expect(await memberships.findForActiveUser(other.id, b.id)).toMatchObject([
      { role: 'owner' },
    ]);
    expect(await db.select().from(familyMembers)).toEqual(
      expect.arrayContaining(rows),
    );
    expect(await db.select().from(families)).toEqual(
      expect.arrayContaining([a, b]),
    );
  }));

it('checks profile constraints and updates family timestamps on direct SQL writes', () =>
  withFamilySchema(async (db) => {
    await expect(
      db.execute(sql`INSERT INTO users (status) VALUES ('unknown')`),
    ).rejects.toMatchObject({ cause: { constraint: 'valid_user_status' } });
    await expect(
      db.insert(users).values({ nickname: '家'.repeat(51) }),
    ).rejects.toMatchObject({ cause: { code: '22001' } });
    const accounts = new DrizzleUsersRepository(db);
    expect(
      await accounts.findActiveForShare(userIdSchema.parse(randomUUID())),
    ).toBeUndefined();
    const [family] = await db
      .insert(families)
      .values({ name: '甲', updatedAt: new Date(0) })
      .returning();
    assert(family);
    await db.execute(
      sql`UPDATE families SET name = '乙' WHERE id = ${family.id}`,
    );
    const [renamed] = await db.select().from(families);
    assert(renamed);
    expect(renamed.createdAt).toEqual(family.createdAt);
    expect(renamed.updatedAt.getTime()).toBeGreaterThan(0);
  }));

it('enforces membership uniqueness, roles, names and foreign keys', () =>
  withFamilySchema(async (db) => {
    const [a, b] = await db.insert(users).values([{}, {}]).returning();
    assert(a && b);
    const [family] = await db
      .insert(families)
      .values({ name: '家庭' })
      .returning();
    assert(family);
    await expect(
      db.insert(families).values({ name: ' \t' }),
    ).rejects.toMatchObject({
      cause: { constraint: 'family_name_not_blank' },
    });

    const insert = (
      userId: string | null,
      role: string,
      name = '家人',
      familyId: string = family.id,
    ) =>
      db.execute(sql`INSERT INTO family_members (family_id, user_id, role, display_name)
      VALUES (${familyId}, ${userId}, ${role}, ${name})`);
    await insert(a.id, 'owner');
    await expect(
      db.update(familyMembers).set({ removedAt: new Date() }),
    ).rejects.toMatchObject({ cause: { constraint: 'owner_not_removed' } });
    await expect(insert(a.id, 'member')).rejects.toMatchObject({
      cause: { code: '23505', constraint: 'family_user_unique' },
    });
    await expect(insert(b.id, 'owner')).rejects.toMatchObject({
      cause: { code: '23505', constraint: 'family_one_owner' },
    });
    await expect(insert(null, 'member', ' ')).rejects.toMatchObject({
      cause: { constraint: 'member_name_not_blank' },
    });
    await expect(insert(b.id, 'admin')).rejects.toMatchObject({
      cause: { constraint: 'valid_member_role' },
    });
    await expect(insert(null, 'owner')).rejects.toMatchObject({
      cause: { constraint: 'valid_member_role' },
    });
    const foreignKey = { cause: { code: '23503' } };
    await expect(
      insert(null, 'member', '家人', randomUUID()),
    ).rejects.toMatchObject(foreignKey);
    await expect(insert(randomUUID(), 'member')).rejects.toMatchObject(
      foreignKey,
    );
  }));
