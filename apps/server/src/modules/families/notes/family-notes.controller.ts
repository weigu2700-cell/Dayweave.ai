import { familyNoteUpdateSchema } from '@dayweave/contracts';
import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  type AuthenticatedRequest,
  SessionGuard,
} from '../../auth/session.guard.js';
import { FamilyNotesService } from './family-notes.service.js';

@Controller('families/:familyId/note')
@UseGuards(SessionGuard)
export class FamilyNotesController {
  constructor(private readonly notes: FamilyNotesService) {}

  @Get()
  read(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    return this.notes.read(req.session.userId, family);
  }

  @Patch()
  save(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    const update = familyNoteUpdateSchema.safeParse(req.body);

    if (!update.success) {
      throw new BadRequestException();
    }

    return this.notes.save(req.session.userId, family, update.data);
  }
}
