import { readFile } from 'node:fs/promises';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { withFamilySchema } from './fixtures/family-schema.js';

it('backfills stable IDs in active and trashed checklists without changing order or completion', () =>
  withFamilySchema(async (db) => {
    const upgrade = sql.raw(await readFile('drizzle/0012_task_step_id.sql', 'utf8'));
    const legacy = [{ title: '牛奶', done: true }, { title: '燕麦', done: false }];
    await db.execute(sql`WITH home AS (INSERT INTO families (name) VALUES ('家') RETURNING id)
      INSERT INTO family_tasks (family_id, title, category, steps, deleted_at, trash_members)
      SELECT id, '采购', '采购', ${JSON.stringify(legacy)}::jsonb,
        CASE WHEN removed THEN now() END, CASE WHEN removed THEN ARRAY[gen_random_uuid()] END
      FROM home CROSS JOIN (VALUES (true), (false)) AS flags(removed)`);

    const read = async () => (await db.execute(sql`SELECT steps FROM family_tasks ORDER BY id`)).rows;
    await db.execute(upgrade);
    const result = await read();
    expect(result).toHaveLength(2);
    const ids = new Set<string>();

    for (const row of result) {
      expect(row.steps).toMatchObject(legacy);

      for (const step of z.array(z.object({ stepId: z.uuid() })).parse(row.steps)) {
        ids.add(step.stepId);
      }
    }

    expect(ids.size).toBe(4);
    await db.execute(upgrade);
    expect(await read()).toEqual(result);
  }));
