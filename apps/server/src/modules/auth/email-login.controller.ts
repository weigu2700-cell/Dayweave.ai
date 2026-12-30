import {
  BadRequestException,
  Body,
  Controller,
  Header,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { z } from 'zod';
import { EmailLoginService } from './email-login.service.js';

// HTTP 联调只接受测试域名，邮箱格式和验证码规则仍由登录服务校验。
const codeRequest = z.strictObject({
  email: z.string().trim().toLowerCase().endsWith('.test'),
});
const loginRequest = codeRequest.extend({ code: z.string() });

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
  signIn(@Body() input: unknown) {
    const parsed = loginRequest.safeParse(input);

    if (!parsed.success) {
      throw new UnauthorizedException();
    }

    return this.login.signIn(parsed.data);
  }
}
