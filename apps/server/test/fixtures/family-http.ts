import assert from 'node:assert/strict';
import type { UserId } from '@dayweave/contracts/identifiers';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { users } from '../../src/database/schema/families.js';
import { SessionsService } from '../../src/modules/sessions/sessions.service.js';
import { type LocalAuthFixture, withLocalAuth } from './local-auth.js';

export async function client(app: NestFastifyApplication, userId: UserId) {
  const { token } = await app.get(SessionsService).issue(userId);
  const headers = { authorization: `Bearer ${token}` };
  return (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: Record<string, unknown> | Record<string, unknown>[],
  ) => app.inject({ method, url, headers, ...(payload && { payload }) });
}

export interface FamilyHttpFixture extends LocalAuthFixture {
  owner: Awaited<ReturnType<typeof client>>;
  other: Awaited<ReturnType<typeof client>>;
  ownerId: UserId;
  otherId: UserId;
}

export function withFamilyHttp(
  run: (fixture: FamilyHttpFixture) => Promise<void>,
) {
  return withLocalAuth(async (fixture) => {
    const [owner, other] = await fixture.db
      .insert(users)
      .values([{}, {}])
      .returning();
    assert(owner && other);
    await run({
      ...fixture,
      owner: await client(fixture.app, owner.id),
      other: await client(fixture.app, other.id),
      ownerId: owner.id,
      otherId: other.id,
    });
  });
}
