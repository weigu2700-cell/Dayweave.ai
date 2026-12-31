import type { FamilyNoteUpdate } from '@dayweave/contracts';
import type { FamilyId, MemberId } from '@dayweave/contracts/identifiers';
import { and, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { familyNotes as notes } from '../../../database/schema/families.js';

const fields = {
  text: notes.text,
  version: notes.version,
  editorMemberId: notes.editorMemberId,
};

export class DrizzleNotesRepository {
  constructor(private readonly db: NodePgDatabase) {}

  async read(familyId: FamilyId) {
    const [note] = await this.db
      .select(fields)
      .from(notes)
      .where(eq(notes.familyId, familyId));
    return note ?? { text: '', version: 0, editorMemberId: null };
  }

  async save(familyId: FamilyId, editorMemberId: MemberId, update: FamilyNoteUpdate) {
    const { text, version } = update;

    // 版本 0 只允许首次写入，后续清空也保留递增版本。
    if (version === 0) {
      const [created] = await this.db
        .insert(notes)
        .values({ familyId, text, editorMemberId, version: 1 })
        .onConflictDoNothing()
        .returning(fields);
      return created;
    }

    const [saved] = await this.db
      .update(notes)
      .set({ text, editorMemberId, version: sql`${notes.version} + 1` })
      .where(and(eq(notes.familyId, familyId), eq(notes.version, version)))
      .returning(fields);
    return saved;
  }
}
