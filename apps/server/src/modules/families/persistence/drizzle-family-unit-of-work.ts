import { NotificationsRepository } from '../notifications/notifications.repository.js';
import { Injectable } from '@nestjs/common';
import { Database } from '../../../database/database.provider.js';
import { DrizzleUsersRepository } from '../../users/users.repository.js';
import { DrizzleFamiliesRepository } from '../core/families.repository.js';
import { DrizzleInvitationsRepository } from '../invitations/family-invitations.repository.js';
import { DrizzleNotesRepository } from '../notes/family-notes.repository.js';
import { DrizzlePollsRepository } from '../polls/family-polls.repository.js';
import { DrizzleTasksRepository } from '../tasks/family-tasks.repository.js';
import { DrizzleMembersRepository } from '../members/family-members.repository.js';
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
        polls: new DrizzlePollsRepository(tx),
        notifications: new NotificationsRepository(tx),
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
