import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { familyMembers, users } from '../../database/schema/families.js';

export const activeUser = (userId: string) =>
  and(eq(users.id, userId), eq(users.status, 'active'));

export async function canSignIn(db: NodePgDatabase, userId: string) {
  return (await db.$count(users, activeUser(userId))) === 1;
}

export async function getFamilyRole(
  db: NodePgDatabase,
  userId: string,
  familyId: string,
) {
  const rows = await db
    .select({ role: familyMembers.role })
    .from(familyMembers)
    .innerJoin(users, eq(users.id, familyMembers.userId))
    .where(and(activeUser(userId), eq(familyMembers.familyId, familyId)));
  return rows.at(0)?.role;
}
