import { randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Database } from '../src/database/database.provider.js';
import { withMigrationDatabase } from '../src/database/migrate.js';
import {
  families,
  familyMembers,
  users,
} from '../src/database/schema/families.js';
import { FamiliesModule } from '../src/modules/families/families.module.js';
import { FamiliesService } from '../src/modules/families/families.service.js';
import { withFamilySchema } from './fixtures/family-schema.js';

const input = { name: ' 家庭 A ', displayName: ' 爸爸 ' };

function withService(
  run: (db: NodePgDatabase, service: FamiliesService) => Promise<void>,
) {
  return withFamilySchema(async (db) => {
    const module = await Test.createTestingModule({ imports: [FamiliesModule] })
      .overrideProvider(Database)
      .useValue({ db })
      .compile();
    try {
      await run(db, module.get(FamiliesService));
    } finally {
      await module.close();
    }
  });
}

it('creates a family and its linked owner with trimmed names', () =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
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

it('rejects blank names and client-supplied identity or role', () =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
    for (const invalid of [
      { name: '  ' },
      { displayName: '\t' },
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
    for (const id of [user.id, randomUUID()]) {
      await expect(service.createFamily(id, input)).rejects.toThrow(
        ForbiddenException,
      );
    }
    expect(await db.$count(families)).toBe(0);
  }));

it('rolls back the family if the owner insert fails', () =>
  withService(async (db, service) => {
    const [user] = await db.insert(users).values({}).returning();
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
    const {
      rows: [session],
    } = await db.execute<{ pid: number; schema: string }>(
      sql`SELECT pg_backend_pid() AS pid, current_schema() AS schema`,
    );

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
