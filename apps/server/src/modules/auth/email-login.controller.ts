import {
  BadRequestException,
  Body,
  Controller,
  Header,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import {
  emailCodeRequestSchema,
  emailLoginRequestSchema,
  type EmailLoginResponse,
} from '@dayweave/contracts/auth';
import { EmailLoginService } from './email-login.service.js';

// 测试域名限制只适用于本机 HTTP 入口。
const localMailbox = ({ email }: { email: string }) => email.endsWith('.test');
const codeRequest = emailCodeRequestSchema.refine(localMailbox);
const loginRequest = emailLoginRequestSchema.refine(localMailbox);

@Controller('auth/email')
export class EmailLoginController {
  constructor(private readonly login: EmailLoginService) {}

  @Post('code')
  @HttpCode(204)
  requestCode(@Body() input: unknown) {
    const parsed = codeRequest.safeParse(input);

    if (!parsed.success) {
      throw new BadRequestException();
    }

    return this.login.requestCode(parsed.data.email);
  }

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async signIn(@Body() input: unknown): Promise<EmailLoginResponse> {
    const parsed = loginRequest.safeParse(input);

    if (!parsed.success) {
      throw new UnauthorizedException();
    }

    const { token, expiresAt } = await this.login.signIn(parsed.data);
    return { token, expiresAt: expiresAt.toISOString() };
  }
}
