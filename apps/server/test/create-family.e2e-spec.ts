import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { userIdSchema } from '@dayweave/contracts/identifiers';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { withMigrationDatabase } from '../src/database/migrate.js';
import {
  families,
  familyMembers,
  users,
} from '../src/database/schema/families.js';
import { withService } from './fixtures/family-service.js';

const input = { name: ' 家庭 A ', displayName: ' 爸爸 ' };

it('creates a family and its linked owner with trimmed names', () =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    const { familyId, memberId } = await service.createFamily(user.id, input);
    expect(await db.select().from(families)).toMatchObject([
      { id: familyId, name: '家庭 A' },
    ]);
    expect(await db.select().from(familyMembers)).toMatchObject([
      {
        id: memberId,
        familyId,
        userId: user.id,
        displayName: '爸爸',
        role: 'owner',
      },
    ]);
  }));

it('preserves 100 Unicode code points after trimming the family name', () =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    const name = '家\nA' + '😀'.repeat(97);
    const { familyId } = await service.createFamily(user.id, {
      ...input,
      name: `  ${name}  `,
    });
    expect((await service.getFamily(user.id, familyId)).name).toBe(name);
  }));

it.each([
  ['empty', ''],
  ['NUL', '甲\0乙'],
  ['unpaired high surrogate', '甲\ud800'],
  ['unpaired low surrogate', '\udc00乙'],
  ['101 code points', '😀'.repeat(101)],
])('rejects a family name with %s before writing either row', (_, name) =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    await expect(
      service.createFamily(user.id, { ...input, name }),
    ).rejects.toThrow(BadRequestException);
    expect(await db.$count(families)).toBe(0);
    expect(await db.$count(familyMembers)).toBe(0);
  }),
);

it('rejects invalid names and client-supplied identity or role', () =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);

    for (const invalid of [
      { name: '  ' },
      { displayName: '\t' },
      { displayName: '家'.repeat(51) },
      { displayName: '甲\0乙' },
      { displayName: '\ud800' },
      { userId: randomUUID() },
      { role: 'member' },
    ]) {
      await expect(
        service.createFamily(user.id, { ...input, ...invalid }),
      ).rejects.toThrow(BadRequestException);
    }

    expect(await db.$count(families)).toBe(0);
  }));

it('rejects disabled and missing accounts without creating a family', () =>
  withService(async (db, service) => {
    const [user] = await db
      .insert(users)
      .values({ status: 'disabled' })
      .returning();
    assert(user);

    for (const id of [user.id, userIdSchema.parse(randomUUID())]) {
      await expect(service.createFamily(id, input)).rejects.toThrow(
        ForbiddenException,
      );
    }

    expect(await db.$count(families)).toBe(0);
  }));

it('rolls back the family if the owner insert fails', () =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    await db.execute(
      sql`ALTER TABLE family_members ADD CONSTRAINT reject_owner CHECK (role <> 'owner')`,
    );
    await expect(service.createFamily(user.id, input)).rejects.toMatchObject({
      cause: { code: '23514', constraint: 'reject_owner' },
    });
    expect(await db.$count(families)).toBe(0);
    expect(await db.$count(familyMembers)).toBe(0);
  }));

it('rechecks the account when a concurrent disable commits first', () =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    assert(user);
    const {
      rows: [session],
    } = await db.execute<{ pid: number; schema: string }>(
      sql`SELECT pg_backend_pid() AS pid, current_schema() AS schema`,
    );
    assert(session);

    await withMigrationDatabase('test', async (writer) => {
      const { pending } = await writer.transaction(async (tx) => {
        await tx.execute(sql`UPDATE ${sql.identifier(session.schema)}.users
          SET status = 'disabled' WHERE id = ${user.id}`);
        const pending = Promise.allSettled([
          service.createFamily(user.id, input),
        ]);

        await vi.waitFor(async () => {
          const waiting = await tx.execute(sql`SELECT 1
            WHERE pg_backend_pid() = ANY(pg_blocking_pids(${session.pid}))`);
          expect(waiting.rowCount).toBe(1);
        });

        return { pending };
      });

      const [result] = await pending;
      expect(result).toMatchObject({
        status: 'rejected',
        reason: expect.any(ForbiddenException),
      });
    });

    expect(await db.$count(families)).toBe(0);
  }));
