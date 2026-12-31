import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { userIdSchema, type UserId } from '@dayweave/contracts/identifiers';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { withMigrationDatabase } from '../src/database/migrate.js';
import {
  families,
  familyMembers,
  users,
} from '../src/database/schema/families.js';
import { withService } from './fixtures/family-service.js';

const secondHome = { name: '家二', displayName: '甲' };

async function seed(db: NodePgDatabase) {
  const [owner, user, outsider] = await db
    .insert(users)
    .values([{ nickname: '账号' }, {}, {}])
    .returning();
  assert(owner && user && outsider);
  const [family] = await db.insert(families).values({ name: '家' }).returning();
  assert(family);
  const familyId = family.id;
  const [parent, linked, child] = await db
    .insert(familyMembers)
    .values([
      { familyId, userId: owner.id, role: 'owner', displayName: '甲' },
      { familyId, userId: user.id, role: 'member', displayName: '乙' },
      { familyId, role: 'member', displayName: '丙' },
    ])
    .returning();
  assert(parent && linked && child);
  return { owner, user, outsider, familyId, parent, linked, child };
}

it('updates only the family display name for self or an unlinked member', () =>
  withService(async (db, service, members) => {
    const { owner, user, familyId, parent, linked, child } = await seed(db);
    const other = await service.createFamily(owner.id, secondHome);
    const name = '😀'.repeat(50);

    for (const [userId, target, displayName] of [
      [owner.id, parent, name],
      [user.id, linked, '家'],
      [owner.id, child, '家'],
    ] as const) {
      const input = { displayName: ` ${displayName} ` };
      const id = target.id.toUpperCase();
      const result = await members.updateDisplayName(
        userId,
        familyId,
        id,
        input,
      );
      expect(result).toStrictEqual({
        memberId: target.id,
        role: target.role,
        hasAccount: target.userId !== null,
        displayName,
      });
      const roster = await members.listMembers(user.id, familyId);
      expect(roster).toContainEqual(result);
    }

    const saved = await db.select().from(familyMembers);
    expect(saved).toEqual(
      expect.arrayContaining([
        { ...parent, displayName: name },
        { ...linked, displayName: '家' },
        { ...child, displayName: '家' },
      ]),
    );
    expect(await service.getFamily(owner.id, familyId)).toMatchObject({
      displayName: name,
    });
    const unchanged = await service.getFamily(owner.id, other.familyId);
    expect(unchanged.displayName).toBe(secondHome.displayName);
    expect(await service.listMyFamilies(user.id)).toMatchObject([
      { displayName: '家' },
    ]);
    expect(
      await db.select().from(users).where(eq(users.id, owner.id)),
    ).toStrictEqual([owner]);
  }));

it('denies edits to other accounts and hides inaccessible families and members', () =>
  withService(async (db, service, members) => {
    const { owner, user, outsider, familyId, parent, linked, child } =
      await seed(db);
    const other = await service.createFamily(owner.id, secondHome);
    const rename = (actor: UserId, id: string, displayName = '新') =>
      members.updateDisplayName(actor, familyId, id, { displayName });
    const missing = new NotFoundException().getResponse();

    for (const [actor, id] of [
      [outsider.id, child.id],
      [owner.id, other.memberId],
      [owner.id, randomUUID()],
    ] as const) {
      const denied = rename(actor, id);
      await expect(denied).rejects.toHaveProperty('response', missing);
    }

    await expect(rename(owner.id, linked.id, '乙')).rejects.toThrow(
      ForbiddenException,
    );

    for (const id of [parent.id, child.id]) {
      await expect(rename(user.id, id)).rejects.toThrow(ForbiddenException);
    }

    await db
      .update(users)
      .set({ status: 'disabled' })
      .where(eq(users.id, user.id));

    for (const actor of [owner.id, user.id, userIdSchema.parse(randomUUID())]) {
      await expect(rename(actor, linked.id)).rejects.toThrow(
        ForbiddenException,
      );
    }

    expect(
      await db.$count(familyMembers, eq(familyMembers.displayName, '新')),
    ).toBe(0);
  }));

it('validates both IDs and the strict request before writing', () =>
  withService(async (db, _, members) => {
    const { owner, familyId, child } = await seed(db);
    const valid = { displayName: '新' };

    for (const [family, id, input] of [
      ['bad', child.id, valid],
      [familyId, 'bad', valid],
      [familyId, child.id, { ...valid, role: 'owner' }],
      [familyId, child.id, { displayName: ' ' }],
      [familyId, child.id, { displayName: '家'.repeat(51) }],
      [familyId, child.id, { displayName: '\0' }],
      [familyId, child.id, { displayName: '\ud800' }],
    ]) {
      const denied = members.updateDisplayName(owner.id, family, id, input);
      await expect(denied).rejects.toThrow(BadRequestException);
    }
  }));

it('skips unchanged names and rolls back failed updates', () =>
  withService(async (db, _, members) => {
    const { owner, familyId, child } = await seed(db);
    // 保留现有行，拒绝任何 UPDATE，以验证重复提交不会触发写入。
    await db.execute(
      sql`ALTER TABLE family_members ADD CONSTRAINT reject_update CHECK (false) NOT VALID`,
    );
    const rename = (displayName: string) =>
      members.updateDisplayName(owner.id, familyId, child.id, { displayName });
    await expect(rename('新')).rejects.toMatchObject({
      cause: { code: '23514', constraint: 'reject_update' },
    });
    await expect(rename(' 丙 ')).resolves.toMatchObject({ displayName: '丙' });
  }));

const races = [
  ['rename', 'disable'],
  ['rename', 'demote'],
  ['rename', 'link'],
  ['rename', 'remove'],
  ['remove', 'disable'],
  ['remove', 'demote'],
  ['remove', 'remove'],
] as const;

it.each(races)(
  '%s rechecks permission after concurrent %s',
  (operation, change) =>
    withService(async (db, _, members) => {
      const { owner, outsider, familyId, parent, child } = await seed(db);
      const {
        rows: [session],
      } = await db.execute<{ pid: number; schema: string }>(
        sql`SELECT pg_backend_pid() AS pid, current_schema() AS schema`,
      );
      assert(session);

      await withMigrationDatabase('test', async (writer) => {
        const { pending } = await writer.transaction(async (tx) => {
          await tx.execute(
            sql`SET LOCAL search_path TO ${sql.identifier(session.schema)}`,
          );
          const updates = {
            disable: sql`UPDATE users SET status = 'disabled' WHERE id = ${owner.id}`,
            demote: sql`UPDATE family_members SET role = 'member' WHERE id = ${parent.id}`,
            link: sql`UPDATE family_members SET user_id = ${outsider.id} WHERE id = ${child.id}`,
            remove: sql`UPDATE family_members SET removed_at = to_timestamp(1) WHERE id = ${child.id}`,
          };
          await tx.execute(updates[change]);
          const pending = Promise.allSettled([
            operation === 'remove'
              ? members.removeMember(owner.id, familyId, child.id)
              : members.updateDisplayName(owner.id, familyId, child.id, {
                  displayName: '新',
                }),
          ]);

          await vi.waitFor(async () => {
            const waiting = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${session.pid}))`);
            expect(waiting.rowCount).toBe(1);
          });

          return { pending };
        });

        const error =
          change === 'remove' ? NotFoundException : ForbiddenException;
        expect(await pending).toMatchObject([
          { status: 'rejected', reason: expect.any(error) },
        ]);
      });

      const [saved] = await db
        .select()
        .from(familyMembers)
        .where(eq(familyMembers.id, child.id));
      assert(saved);
      expect(saved.displayName).toBe(child.displayName);
      expect(saved.removedAt).toEqual(
        change === 'remove' ? new Date(1000) : null,
      );
    }),
);
