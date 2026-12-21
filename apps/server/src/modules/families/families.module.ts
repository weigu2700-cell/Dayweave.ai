import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { UsersModule } from '../users/users.module.js';
import { DrizzleFamilyUnitOfWork } from './drizzle-family-unit-of-work.js';
import { FamilyUnitOfWork } from './family-unit-of-work.js';
import { FamiliesService } from './families.service.js';
import { FamilyInvitationsRepository } from './family-invitations.repository.js';
import { FamilyInvitationsService } from './family-invitations.service.js';
import { FamilyMembersRepository } from './family-members.repository.js';
import { FamilyMembersService } from './family-members.service.js';

@Module({
  imports: [DatabaseModule, UsersModule],
  providers: [
    { provide: FamilyUnitOfWork, useClass: DrizzleFamilyUnitOfWork },
    FamiliesService,
    FamilyInvitationsRepository,
    FamilyInvitationsService,
    FamilyMembersRepository,
    FamilyMembersService,
  ],
})
export class FamiliesModule {}
