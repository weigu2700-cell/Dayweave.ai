import { generateKeySync } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from '../../database/database.module.js';
import { Database } from '../../database/database.provider.js';
import { FamiliesController } from '../families/families.controller.js';
import { FamiliesModule } from '../families/families.module.js';
import {
  AcceptInvitationController,
  FamilyInvitationsController,
} from '../families/family-invitations.controller.js';
import { FamilyMembersController } from '../families/family-members.controller.js';
import { FamilyNotesController } from '../families/family-notes.controller.js';
import { FamilyTasksController } from '../families/family-tasks.controller.js';
import { TaskDraftsController } from '../families/task-drafts.controller.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { EmailLoginController } from './email-login.controller.js';
import { EmailLoginRepository } from './email-login.repository.js';
import { EmailLoginService } from './email-login.service.js';
import { LocalInbox } from './local-inbox.js';
import { SessionController } from './session.controller.js';

@Module({
  imports: [ConfigModule, DatabaseModule, SessionsModule, FamiliesModule],
  controllers: [
    EmailLoginController,
    SessionController,
    FamiliesController,
    FamilyNotesController,
    FamilyTasksController,
    TaskDraftsController,
    FamilyMembersController,
    FamilyInvitationsController,
    AcceptInvitationController,
  ],
  providers: [
    LocalInbox,
    {
      provide: EmailLoginService,
      inject: [Database, LocalInbox],
      useFactory: (database: Database, inbox: LocalInbox) =>
        new EmailLoginService(
          new EmailLoginRepository(database.db),
          generateKeySync('hmac', { length: 256 }),
          (email, code) => inbox.deliver(email, code),
        ),
    },
  ],
})
export class LocalAuthModule {}
