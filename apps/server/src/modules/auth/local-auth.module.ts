import { generateKeySync } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from '../../database/database.module.js';
import { Database } from '../../database/database.provider.js';
import { FamiliesController } from '../families/core/families.controller.js';
import { FamiliesModule } from '../families/families.module.js';
import {
  AcceptInvitationController,
  FamilyInvitationsController,
} from '../families/invitations/family-invitations.controller.js';
import { FamilyMembersController } from '../families/members/family-members.controller.js';
import { FamilyNotesController } from '../families/notes/family-notes.controller.js';
import { FamilyTasksController } from '../families/tasks/family-tasks.controller.js';
import { TaskDraftsController } from '../families/drafts/task-drafts.controller.js';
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
