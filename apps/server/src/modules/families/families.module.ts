import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { DrizzleFamilyUnitOfWork } from './drizzle-family-unit-of-work.js';
import { FamilyUnitOfWork } from './family-unit-of-work.js';
import { FamiliesService } from './families.service.js';
import { FamilyInvitationsService } from './family-invitations.service.js';
import { FamilyMembersService } from './family-members.service.js';

@Module({
  imports: [DatabaseModule],
  exports: [FamiliesService, FamilyMembersService, FamilyInvitationsService],
  providers: [
    { provide: FamilyUnitOfWork, useClass: DrizzleFamilyUnitOfWork },
    FamiliesService,
    FamilyInvitationsService,
    FamilyMembersService,
  ],
})
export class FamiliesModule {}
