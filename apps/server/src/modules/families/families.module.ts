import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { UsersModule } from '../users/users.module.js';
import { FamiliesRepository } from './families.repository.js';
import { FamiliesService } from './families.service.js';
import { FamilyMembersRepository } from './family-members.repository.js';
import { FamilyMembersService } from './family-members.service.js';

@Module({
  imports: [DatabaseModule, UsersModule],
  providers: [
    FamiliesRepository,
    FamiliesService,
    FamilyMembersRepository,
    FamilyMembersService,
  ],
})
export class FamiliesModule {}
