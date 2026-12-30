import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { userIdSchema, type UserId } from '@dayweave/contracts/identifiers';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import { familyMembers, users } from '../src/database/schema/families.js';
import { withService } from './fixtures/family-service.js';

const home = { name: '甲', displayName: ' 家长 ' };
const child = { displayName: ' 子 ' };

it('adds distinct unlinked members with trimmed names, including duplicates', () =>
  withService(async (db, families, members) => {
    const [owner] = await db.insert(users).values({}).returning();
    assert(owner);
    const limit = '😀'.repeat(50);
    const { familyId } = await families.createFamily(owner.id, {
      ...home,
      displayName: ` ${limit} `,
    });
    const ids = new Set<string>();

    for (const name of ['子', '子', limit]) {
      const member = await members.addUnlinkedMember(owner.id, familyId, {
        displayName: ` ${name} `,
      });
      expect(member).toStrictEqual({
        memberId: expect.any(String),
        displayName: name,
        role: 'member',
        hasAccount: false,
      });
      ids.add(member.memberId);
      expect(await members.listMembers(owner.id, familyId)).toContainEqual(
        member,
      );
    }

    expect(ids.size).toBe(3);
    expect(await db.$count(users)).toBe(1);
  }));

it('rejects invalid names, family IDs and attempts to set other fields', () =>
  withService(async (db, families, members) => {
    const [owner] = await db.insert(users).values({}).returning();
    assert(owner);
    const { familyId } = await families.createFamily(owner.id, home);
    const add = (input: unknown, id: unknown = familyId) =>
      members.addUnlinkedMember(owner.id, id, input);
    await expect(add(child, 'invalid')).rejects.toThrow(BadRequestException);

    for (const input of [
      {},
      { displayName: ' \t' },
      { displayName: '家'.repeat(51) },
      { displayName: '甲\0乙' },
      { displayName: '\ud800' },
      { ...child, role: 'owner' },
      { ...child, userId: randomUUID() },
      { ...child, hasAccount: true },
      { ...child, memberId: randomUUID() },
    ]) {
      await expect(add(input)).rejects.toThrow(BadRequestException);
    }

    expect(await db.$count(familyMembers)).toBe(1);
  }));

it('requires an active owner in the target family without revealing other families', () =>
  withService(async (db, families, members) => {
    const [a, b] = await db.insert(users).values([{}, {}]).returning();
    assert(a && b);
    const { familyId } = await families.createFamily(a.id, home);
    await families.createFamily(b.id, home);
    const add = (id: UserId, target: unknown = familyId) =>
      members.addUnlinkedMember(id, target, child);
    const notFound = new NotFoundException().getResponse();

    for (const target of [familyId, randomUUID()]) {
      const denied = add(b.id, target);
      await expect(denied).rejects.toThrow(NotFoundException);
      await expect(denied).rejects.toHaveProperty('response', notFound);
    }

    await db.insert(familyMembers).values({
      familyId,
      userId: b.id,
      displayName: '家人',
      role: 'member',
    });
    await db
      .update(users)
      .set({ status: 'disabled' })
      .where(eq(users.id, a.id));

    for (const id of [b.id, a.id, userIdSchema.parse(randomUUID())]) {
      await expect(add(id)).rejects.toThrow(ForbiddenException);
    }

    expect(await db.$count(familyMembers)).toBe(3);
  }));

it('leaves the roster unchanged if the member insert fails', () =>
  withService(async (db, families, members) => {
    const [owner] = await db.insert(users).values({}).returning();
    assert(owner);
    const { familyId } = await families.createFamily(owner.id, home);
    await db.execute(
      sql`ALTER TABLE family_members ADD CONSTRAINT reject_member CHECK (role <> 'member')`,
    );
    await expect(
      members.addUnlinkedMember(owner.id, familyId, child),
    ).rejects.toMatchObject({
      cause: { code: '23514', constraint: 'reject_member' },
    });
    expect(await db.$count(familyMembers)).toBe(1);
  }));

it.each(['disable', 'demote'])(
  'rechecks permission after a concurrent %s',
  (change) =>
    withService(async (db, families, members) => {
      const [owner] = await db.insert(users).values({}).returning();
      assert(owner);
      const { familyId, memberId } = await families.createFamily(
        owner.id,
        home,
      );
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

          if (change === 'disable') {
            await tx
              .update(users)
              .set({ status: 'disabled' })
              .where(eq(users.id, owner.id));
          } else {
            await tx
              .update(familyMembers)
              .set({ role: 'member' })
              .where(eq(familyMembers.id, memberId));
          }

          const pending = Promise.allSettled([
            members.addUnlinkedMember(owner.id, familyId, child),
          ]);

          await vi.waitFor(async () => {
            const waiting = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${session.pid}))`);
            expect(waiting.rowCount).toBe(1);
          });

          return { pending };
        });

        expect(await pending).toMatchObject([
          { status: 'rejected', reason: expect.any(ForbiddenException) },
        ]);
      });

      expect(await db.$count(familyMembers)).toBe(1);
    }),
);
