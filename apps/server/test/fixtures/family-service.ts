import { Test } from '@nestjs/testing';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Database } from '../../src/database/database.provider.js';
import { FamiliesModule } from '../../src/modules/families/families.module.js';
import { FamiliesService } from '../../src/modules/families/families.service.js';
import { withFamilySchema } from './family-schema.js';

export function withService(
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
