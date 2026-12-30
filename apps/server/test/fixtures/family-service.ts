import { Test } from '@nestjs/testing';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Database } from '../../src/database/database.provider.js';
import { FamiliesModule } from '../../src/modules/families/families.module.js';
import { FamiliesService } from '../../src/modules/families/core/families.service.js';
import { FamilyInvitationsService } from '../../src/modules/families/invitations/family-invitations.service.js';
import { FamilyMembersService } from '../../src/modules/families/members/family-members.service.js';
import { withFamilySchema } from './family-schema.js';

export function withService(
  run: (
    db: NodePgDatabase,
    service: FamiliesService,
    members: FamilyMembersService,
    invitations: FamilyInvitationsService,
  ) => Promise<void>,
) {
  return withFamilySchema(async (db) => {
    const module = await Test.createTestingModule({ imports: [FamiliesModule] })
      .overrideProvider(Database)
      .useValue({ db })
      .compile();

    try {
      const families = module.get(FamiliesService);
      const invitations = module.get(FamilyInvitationsService);
      await run(db, families, module.get(FamilyMembersService), invitations);
    } finally {
      await module.close();
    }
  });
}
