import type { FamilyNoteUpdate } from '@dayweave/contracts';
import type { UserId } from '@dayweave/contracts/identifiers';
import { BusinessConflictException } from '../../../common/errors/business-conflict.exception.js';
import { Injectable } from '@nestjs/common';
import { FamilyMembersService } from '../members/family-members.service.js';

@Injectable()
export class FamilyNotesService {
  constructor(private readonly members: FamilyMembersService) {}

  read(userId: UserId, family: string) {
    return this.members.withMember(userId, family, (tx, id) =>
      tx.notes.read(id),
    );
  }

  save(userId: UserId, family: string, update: FamilyNoteUpdate) {
    return this.members.withMember(userId, family, async (tx, id, editor) => {
      const saved = await tx.notes.save(id, editor, update);

      if (!saved) {
        throw new BusinessConflictException('NOTE_VERSION_CONFLICT');
      }

      return saved;
    });
  }
}
