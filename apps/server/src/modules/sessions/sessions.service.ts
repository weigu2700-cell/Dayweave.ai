import { createHash, randomBytes } from 'node:crypto';
import { sessionTokenSchema } from '@dayweave/contracts/auth';
import type { UserId } from '@dayweave/contracts/identifiers';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { SessionsRepository } from './sessions.repository.js';

function tokenHash(token: unknown): string {
  const parsed = sessionTokenSchema.safeParse(token);

  if (!parsed.success) {
    throw new UnauthorizedException();
  }

  return createHash('sha256').update(parsed.data).digest('hex');
}

export function createSessionCredential() {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: tokenHash(token) };
}

@Injectable()
export class SessionsService {
  constructor(private readonly sessions: SessionsRepository) {}

  // 只允许已验证身份的内部登录流程签发，用户 ID 不取自客户端请求。
  async issue(userId: UserId) {
    const { token, hash } = createSessionCredential();
    const created = await this.sessions.create(userId, hash);

    if (!created) {
      throw new UnauthorizedException();
    }

    return { token, expiresAt: created.expiresAt };
  }

  async restore(token: unknown) {
    const session = await this.sessions.findActive(tokenHash(token));

    if (!session) {
      throw new UnauthorizedException();
    }

    return session;
  }

  async logout(token: unknown): Promise<void> {
    const revoked = await this.sessions.revoke(tokenHash(token));

    if (!revoked) {
      throw new UnauthorizedException();
    }
  }
}
