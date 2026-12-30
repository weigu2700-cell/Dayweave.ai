import type { SessionResponse } from '@dayweave/contracts/auth';
import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { SessionsService } from '../sessions/sessions.service.js';
import {
  type AuthenticatedRequest,
  SessionGuard,
  withBearer,
} from './session.guard.js';

@Controller('auth/session')
export class SessionController {
  constructor(private readonly sessions: SessionsService) {}

  @Get()
  @UseGuards(SessionGuard)
  @Header('Cache-Control', 'no-store')
  current(@Req() request: AuthenticatedRequest): SessionResponse {
    const { userId, expiresAt } = request.session;
    return { userId, expiresAt: expiresAt.toISOString() };
  }

  @Delete()
  @HttpCode(204)
  logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    // 撤销事务会在取得行锁后复查有效期，无需先恢复一次会话。
    return withBearer(request, reply, (token) => this.sessions.logout(token));
  }
}
