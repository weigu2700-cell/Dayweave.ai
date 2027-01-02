import type { UserId } from '@dayweave/contracts/identifiers';
import { Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe.js';
import { CurrentUserId } from '../../auth/current-user-id.decorator.js';
import { SessionGuard } from '../../auth/session.guard.js';
import { FamilyMembersService } from '../members/family-members.service.js';

const query = z.strictObject({
  include: z.literal('assignments').optional(),
  filter: z.enum(['all', 'unread']).default('all'),
  limit: z.string().regex(/^[1-9]\d?$/).transform(Number).pipe(z.number().max(50)).default(20),
  cursor: z.string().max(64).refine((s) => !s.startsWith('0000')).transform((s) => s.split('_'))
    .pipe(z.tuple([z.iso.datetime({ precision: 3 }), z.uuid()])).optional(),
});

export type InboxQuery = z.output<typeof query>;

@Controller('families/:familyId/notifications')
@UseGuards(SessionGuard)
export class NotificationsController {
  constructor(private readonly members: FamilyMembersService) {}

  @Get()
  list(
    @CurrentUserId() user: UserId,
    @Param('familyId') family: string,
    @Query(new ZodValidationPipe(query)) options: InboxQuery,
  ) {
    return this.members.withMember(user, family, (tx, id, member) =>
      tx.notifications.list(id, member, options),
    );
  }

  @Patch(':id/read')
  read(
    @CurrentUserId() user: UserId,
    @Param('familyId') family: string,
    @Param('id', new ZodValidationPipe(z.uuid())) notification: string,
  ) {
    return this.members.withMember(user, family, (tx, id, member) =>
      tx.notifications.read(id, member, notification),
    );
  }
}
