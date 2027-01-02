import { NotificationsController } from './notifications/notifications.controller.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SessionsModule } from '../sessions/sessions.module.js';
import { FamilyChanges } from './core/family-changes.js';
import { FamiliesController } from './core/families.controller.js';
import { FamiliesModule } from './families.module.js';
import {
  AcceptInvitationController,
  FamilyInvitationsController,
} from './invitations/family-invitations.controller.js';
import { FamilyMembersController } from './members/family-members.controller.js';
import { FamilyNotesController } from './notes/family-notes.controller.js';
import { FamilyPollsController } from './polls/family-polls.controller.js';
import { FamilyTasksController } from './tasks/family-tasks.controller.js';
import { TaskDraftsController } from './drafts/task-drafts.controller.js';
import { TaskDraftsService } from './drafts/task-drafts.service.js';

@Module({
  imports: [ConfigModule, SessionsModule, FamiliesModule],
  controllers: [
    FamiliesController,
    NotificationsController,
    FamilyNotesController,
    FamilyPollsController,
    FamilyTasksController,
    TaskDraftsController,
    FamilyMembersController,
    FamilyInvitationsController,
    AcceptInvitationController,
  ],
  providers: [TaskDraftsService, FamilyChanges],
})
export class FamiliesHttpModule {}
