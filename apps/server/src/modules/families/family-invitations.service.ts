import { createHash, randomBytes } from 'node:crypto';
import {
  invitationIdSchema,
  type UserId,
} from '@dayweave/contracts/identifiers';
import type {
  AcceptFamilyInvitationRequest,
  AcceptFamilyInvitationResponse,
  CreateFamilyInvitationResponse,
  FamilyInvitationSummary,
} from '@dayweave/contracts';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { Database } from '../../database/database.provider.js';
import { UsersRepository } from '../users/users.repository.js';
import { FamilyInvitationsRepository } from './family-invitations.repository.js';
import { FamilyMembersRepository } from './family-members.repository.js';
import { FamilyMembersService } from './family-members.service.js';
import { memberDisplayName } from './family-validation.js';

const acceptance = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  displayName: memberDisplayName,
}) satisfies z.ZodType<AcceptFamilyInvitationRequest>;

const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class FamilyInvitationsService {
  constructor(
    private readonly database: Database,
    private readonly users: UsersRepository,
    private readonly memberships: FamilyMembersRepository,
    private readonly members: FamilyMembersService,
    private readonly invitations: FamilyInvitationsRepository,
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
        const row = await this.invitations.create(tx, {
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
    const parsed = acceptance.safeParse(input);
    if (!parsed.success) throw new BadRequestException();
    const { token, displayName } = parsed.data;

    return this.database.db.transaction(async (tx) => {
      const user = await this.users.findActiveForShare(tx, userId);
      if (!user) throw new ForbiddenException();
      const invite = await this.invitations.lockActive(tx, hashToken(token));
      if (!invite) throw new NotFoundException();

      const { familyId } = invite;
      const memberId = await this.memberships.join(
        tx,
        familyId,
        user.id,
        displayName,
      );
      if (!memberId) throw new ConflictException();

      const accepted = await this.invitations.accept(
        tx,
        invite.id,
        user.id,
        memberId,
      );
      if (!accepted) throw new NotFoundException();
      return { familyId, memberId };
    });
  }

  listActiveInvitations(
    userId: UserId,
    familyId: unknown,
  ): Promise<FamilyInvitationSummary[]> {
    return this.members.withOwner(userId, familyId, (tx, id) =>
      this.invitations.listActive(tx, id),
    );
  }

  async revokeInvitation(
    userId: UserId,
    familyId: unknown,
    invitationId: unknown,
  ): Promise<void> {
    const parsed = invitationIdSchema.safeParse(invitationId);
    if (!parsed.success) throw new BadRequestException();
    await this.members.withOwner(userId, familyId, async (tx, id) => {
      const revoked = await this.invitations.revoke(tx, id, parsed.data);
      if (!revoked) throw new NotFoundException();
    });
  }
}
