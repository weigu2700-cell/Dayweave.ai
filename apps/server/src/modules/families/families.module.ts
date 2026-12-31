import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { DrizzleFamilyUnitOfWork } from './persistence/drizzle-family-unit-of-work.js';
import { FamilyUnitOfWork } from './persistence/family-unit-of-work.js';
import { FamiliesService } from './core/families.service.js';
import { FamilyInvitationsService } from './invitations/family-invitations.service.js';
import { FamilyMembersService } from './members/family-members.service.js';
import { FamilyNotesService } from './notes/family-notes.service.js';
import { FamilyTasksService } from './tasks/family-tasks.service.js';

@Module({
  imports: [DatabaseModule],
  exports: [
    FamiliesService,
    FamilyMembersService,
    FamilyInvitationsService,
    FamilyNotesService,
    FamilyTasksService,
  ],
  providers: [
    { provide: FamilyUnitOfWork, useClass: DrizzleFamilyUnitOfWork },
    FamiliesService,
    FamilyInvitationsService,
    FamilyMembersService,
    FamilyNotesService,
    FamilyTasksService,
  ],
})
export class FamiliesModule {}
