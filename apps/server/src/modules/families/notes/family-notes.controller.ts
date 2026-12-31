import { familyNoteUpdateSchema, type FamilyNoteUpdate } from '@dayweave/contracts';
import type { UserId } from '@dayweave/contracts/identifiers';
import { Body, Controller, Get, Param, Patch, UseGuards, UseInterceptors } from '@nestjs/common';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { CurrentUserId } from '../../auth/current-user-id.decorator.js';
import { NotifyFamily } from '../core/family-changes.js';
import { SessionGuard } from '../../auth/session.guard.js';
import { FamilyNotesService } from './family-notes.service.js';

@Controller('families/:familyId/note')
@UseGuards(SessionGuard)
@UseInterceptors(NotifyFamily)
export class FamilyNotesController {
  constructor(private readonly notes: FamilyNotesService) {}

  @Get()
  read(@CurrentUserId() userId: UserId, @Param('familyId') family: string) {
    return this.notes.read(userId, family);
  }

  @Patch()
  save(
    @CurrentUserId() userId: UserId,
    @Param('familyId') family: string,
    @Body(new ZodValidationPipe(familyNoteUpdateSchema)) update: FamilyNoteUpdate,
  ) {
    return this.notes.save(userId, family, update);
  }
}
