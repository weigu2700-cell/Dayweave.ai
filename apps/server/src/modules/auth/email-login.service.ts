import { createHmac, randomInt, type KeyObject } from 'node:crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { z } from 'zod';
import { createSessionCredential } from '../sessions/sessions.service.js';
import { EmailLoginRepository } from './email-login.repository.js';

const emailAddress = z.string().trim().toLowerCase().max(254).pipe(z.email());
const verification = z.strictObject({
  email: emailAddress,
  code: z.string().regex(/^[0-9]{6}$/),
});

export class EmailLoginService {
  constructor(
    private readonly repository: EmailLoginRepository,
    private readonly key: KeyObject,
    private readonly sendCode: (email: string, code: string) => Promise<void>,
  ) {}

  private digest(email: string, code: string): string {
    return createHmac('sha256', this.key)
      .update(`${email}\0${code}`)
      .digest('hex');
  }

  async requestCode(input: unknown): Promise<void> {
    const parsed = emailAddress.safeParse(input);

    if (!parsed.success) {
      throw new BadRequestException();
    }

    const email = parsed.data;
    const previous = await this.repository.previousDigest(email);
    let code: string;
    let digest: string;

    do {
      code = randomInt(1_000_000).toString().padStart(6, '0');
      digest = this.digest(email, code);
    } while (digest === previous);

    const issued = await this.repository.issue(email, digest);

    if (issued) {
      await this.sendCode(email, code);
    }
  }

  async signIn(input: unknown) {
    const parsed = verification.safeParse(input);

    if (!parsed.success) {
      throw new UnauthorizedException();
    }

    const { email, code } = parsed.data;
    const { token, hash } = createSessionCredential();
    const session = await this.repository.signIn(
      email,
      this.digest(email, code),
      hash,
    );

    // 在事务提交后拒绝，避免错误次数或停用账号已用过的验证码被回滚。
    if (!session) {
      throw new UnauthorizedException();
    }

    return { token, expiresAt: session.expiresAt };
  }
}
