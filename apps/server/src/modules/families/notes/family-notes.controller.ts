import { familyNoteUpdateSchema } from '@dayweave/contracts';
import {
  BadRequestException,
  ConflictException,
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
import { FamilyMembersService } from '../members/family-members.service.js';

@Controller('families/:familyId/note')
@UseGuards(SessionGuard)
export class FamilyNotesController {
  constructor(private readonly members: FamilyMembersService) {}

  @Get()
  read(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    return this.members.withMember(req.session.userId, family, (tx, id) =>
      tx.notes.read(id),
    );
  }

  @Patch()
  save(@Req() req: AuthenticatedRequest, @Param('familyId') family: string) {
    const update = familyNoteUpdateSchema.safeParse(req.body);

    if (!update.success) {
      throw new BadRequestException();
    }

    return this.members.withMember(req.session.userId, family, async (tx, id, editor) => {
      const saved = await tx.notes.save(id, editor, update.data);

      if (!saved) {
        throw new ConflictException();
      }

      return saved;
    });
  }
}
