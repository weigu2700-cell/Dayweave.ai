import { createHash, randomBytes } from 'node:crypto';
import type {
  CreateFamilyInvitationResponse,
  FamilyInvitationSummary,
} from '@dayweave/contracts';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { FamilyInvitationsRepository } from './family-invitations.repository.js';
import { FamilyMembersService } from './family-members.service.js';

@Injectable()
export class FamilyInvitationsService {
  constructor(
    private readonly members: FamilyMembersService,
    private readonly invitations: FamilyInvitationsRepository,
  ) {}

  createInvitation(
    userId: string,
    familyId: unknown,
  ): Promise<CreateFamilyInvitationResponse> {
    return this.members.withOwner(
      userId,
      familyId,
      async (tx, id, memberId) => {
        const token = randomBytes(32).toString('base64url');
        const row = await this.invitations.create(tx, {
          familyId: id,
          createdByMemberId: memberId,
          tokenHash: createHash('sha256').update(token).digest('hex'),
        });
        return { ...row, token };
      },
    );
  }

  listActiveInvitations(
    userId: string,
    familyId: unknown,
  ): Promise<FamilyInvitationSummary[]> {
    return this.members.withOwner(userId, familyId, (tx, id) =>
      this.invitations.listActive(tx, id),
    );
  }

  async revokeInvitation(
    userId: string,
    familyId: unknown,
    invitationId: unknown,
  ): Promise<void> {
    const parsed = z.uuid().safeParse(invitationId);
    if (!parsed.success) throw new BadRequestException();
    await this.members.withOwner(userId, familyId, async (tx, id) => {
      const revoked = await this.invitations.revoke(tx, id, parsed.data);
      if (!revoked) throw new NotFoundException();
    });
  }
}
