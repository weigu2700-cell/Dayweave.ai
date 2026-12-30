import { Injectable } from '@nestjs/common';
import { Database } from '../../database/database.provider.js';
import { DrizzleUsersRepository } from '../users/users.repository.js';
import { DrizzleFamiliesRepository } from './families.repository.js';
import { DrizzleInvitationsRepository } from './family-invitations.repository.js';
import { DrizzleNotesRepository } from './family-notes.repository.js';
import { DrizzleTasksRepository } from './family-tasks.repository.js';
import { DrizzleMembersRepository } from './family-members.repository.js';
import {
  type FamilyTransaction,
  FamilyUnitOfWork,
} from './family-unit-of-work.js';

@Injectable()
export class DrizzleFamilyUnitOfWork extends FamilyUnitOfWork {
  readonly families: FamilyUnitOfWork['families'];
  readonly members: FamilyUnitOfWork['members'];

  constructor(private readonly database: Database) {
    super();
    this.families = new DrizzleFamiliesRepository(database.db);
    this.members = new DrizzleMembersRepository(database.db);
  }

  transaction<T>(run: (repos: FamilyTransaction) => Promise<T>): Promise<T> {
    return this.database.db.transaction((tx) =>
      run({
        notes: new DrizzleNotesRepository(tx),
        tasks: new DrizzleTasksRepository(tx),
        users: new DrizzleUsersRepository(tx),
        families: new DrizzleFamiliesRepository(tx),
        members: new DrizzleMembersRepository(tx),
        invitations: new DrizzleInvitationsRepository(tx),
      }),
    );
  }
}
