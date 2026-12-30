import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { DrizzleFamilyUnitOfWork } from './persistence/drizzle-family-unit-of-work.js';
import { FamilyUnitOfWork } from './persistence/family-unit-of-work.js';
import { FamiliesService } from './core/families.service.js';
import { FamilyInvitationsService } from './invitations/family-invitations.service.js';
import { FamilyMembersService } from './members/family-members.service.js';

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
