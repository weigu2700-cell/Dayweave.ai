import { profileUpdateSchema } from '@dayweave/contracts/auth';
import type { UserId } from '@dayweave/contracts/identifiers';
import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { parseRequest } from '../../common/parse-request.js';
import { CurrentUserId } from './current-user-id.decorator.js';
import { ProfileRepository } from './profile.repository.js';
import { SessionGuard } from './session.guard.js';

@Controller('auth/profile')
@UseGuards(SessionGuard)
export class ProfileController {
  constructor(private readonly profiles: ProfileRepository) {}

  @Get()
  get(@CurrentUserId() userId: UserId) {
    return this.profiles.get(userId);
  }

  @Patch()
  update(@CurrentUserId() userId: UserId, @Body() input: unknown) {
    return this.profiles.update(
      userId,
      parseRequest(profileUpdateSchema, input),
    );
  }
}
