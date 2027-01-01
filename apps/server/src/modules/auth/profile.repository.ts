import { profileSchema, type ProfileUpdate } from '@dayweave/contracts/auth';
import type { UserId } from '@dayweave/contracts/identifiers';
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { Database } from '../../database/database.provider.js';
import { users } from '../../database/schema/families.js';

const ownAccount = (id: UserId) =>
  and(eq(users.id, id), eq(users.status, 'active'));
const fields = {
  email: sql<string>`coalesce(${users.email}, '')`,
  nickname: sql<string>`coalesce(${users.nickname}, '')`,
  avatarColor: users.avatarColor,
  theme: users.theme,
  accent: users.accent,
  language: users.language,
  calendarView: users.calendarView,
  reduceMotion: users.reduceMotion,
  version: users.profileVersion,
};

@Injectable()
export class ProfileRepository {
  constructor(private readonly database: Database) {}

  async get(id: UserId) {
    const [profile] = await this.database.db
      .select(fields)
      .from(users)
      .where(ownAccount(id));

    if (!profile) {
      throw new UnauthorizedException();
    }

    return profileSchema.parse(profile);
  }

  async update(id: UserId, { version, nickname, ...changes }: ProfileUpdate) {
    const [profile] = await this.database.db
      .update(users)
      .set({
        ...changes,
        // 仅规范化新输入，改偏好时保留旧昵称的空白及 NULL。
        nickname: sql`case when ${fields.nickname} = ${nickname} then ${users.nickname} else ${nickname.trim()} end`,
        profileVersion: version + 1,
        updatedAt: sql`now()`,
      })
      .where(and(ownAccount(id), eq(users.profileVersion, version)))
      .returning(fields);

    if (!profile) {
      throw new ConflictException();
    }

    return profileSchema.parse(profile);
  }
}
