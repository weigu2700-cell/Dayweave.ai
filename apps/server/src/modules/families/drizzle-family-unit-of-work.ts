import { Injectable } from '@nestjs/common';
import { Database } from '../../database/database.provider.js';
import { UsersRepository } from '../users/users.repository.js';
import { DrizzleFamiliesRepository } from './families.repository.js';
import {
  type FamilyTransaction,
  FamilyUnitOfWork,
} from './family-unit-of-work.js';

@Injectable()
export class DrizzleFamilyUnitOfWork extends FamilyUnitOfWork {
  readonly families: FamilyUnitOfWork['families'];

  constructor(
    private readonly database: Database,
    private readonly users: UsersRepository,
  ) {
    super();
    this.families = new DrizzleFamiliesRepository(database.db);
  }

  transaction<T>(run: (repos: FamilyTransaction) => Promise<T>): Promise<T> {
    return this.database.db.transaction((tx) =>
      run({
        users: {
          findActiveForShare: (id) => this.users.findActiveForShare(tx, id),
        },
        families: new DrizzleFamiliesRepository(tx),
      }),
    );
  }
}
