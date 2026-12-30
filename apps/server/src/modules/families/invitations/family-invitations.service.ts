import { createHash, randomBytes } from 'node:crypto';
import {
  invitationIdSchema,
  type UserId,
} from '@dayweave/contracts/identifiers';
import {
  acceptFamilyInvitationRequestSchema,
  type AcceptFamilyInvitationResponse,
  type CreateFamilyInvitationResponse,
  type FamilyInvitationSummary,
} from '@dayweave/contracts';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FamilyUnitOfWork } from '../persistence/family-unit-of-work.js';
import { FamilyMembersService } from '../members/family-members.service.js';

const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class FamilyInvitationsService {
  constructor(
    private readonly unitOfWork: FamilyUnitOfWork,
    private readonly members: FamilyMembersService,
  ) {}

  createInvitation(
    userId: UserId,
    familyId: unknown,
  ): Promise<CreateFamilyInvitationResponse> {
    return this.members.withOwner(
      userId,
      familyId,
      async (tx, id, memberId) => {
        const token = randomBytes(32).toString('base64url');
        const row = await tx.invitations.create({
          familyId: id,
          createdByMemberId: memberId,
          tokenHash: hashToken(token),
        });
        return { ...row, token };
      },
    );
  }

  async acceptInvitation(
    userId: UserId,
    input: unknown,
  ): Promise<AcceptFamilyInvitationResponse> {
    const parsed = acceptFamilyInvitationRequestSchema.safeParse(input);

    if (!parsed.success) {
      throw new BadRequestException();
    }

    const { token, displayName } = parsed.data;

    return this.unitOfWork.transaction(async (tx) => {
      const user = await tx.users.findActiveForShare(userId);

      if (!user) {
        throw new ForbiddenException();
      }

      const invite = await tx.invitations.lockActive(hashToken(token));

      if (!invite) {
        throw new NotFoundException();
      }

      const { familyId } = invite;
      const memberId = await tx.members.join(familyId, user.id, displayName);

      if (!memberId) {
        throw new ConflictException();
      }

      const accepted = await tx.invitations.accept(
        invite.id,
        user.id,
        memberId,
      );

      if (!accepted) {
        throw new NotFoundException();
      }

      return { familyId, memberId };
    });
  }

  listActiveInvitations(
    userId: UserId,
    familyId: unknown,
  ): Promise<FamilyInvitationSummary[]> {
    return this.members.withOwner(userId, familyId, (tx, id) =>
      tx.invitations.listActive(id),
    );
  }

  async revokeInvitation(
    userId: UserId,
    familyId: unknown,
    invitationId: unknown,
  ): Promise<void> {
    const parsed = invitationIdSchema.safeParse(invitationId);

    if (!parsed.success) {
      throw new BadRequestException();
    }

    await this.members.withOwner(userId, familyId, async (tx, id) => {
      const revoked = await tx.invitations.revoke(id, parsed.data);

      if (!revoked) {
        throw new NotFoundException();
      }
    });
  }
}
