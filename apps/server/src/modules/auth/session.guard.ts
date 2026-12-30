import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { SessionsService } from '../sessions/sessions.service.js';

export interface AuthenticatedRequest extends FastifyRequest {
  session: Awaited<ReturnType<SessionsService['restore']>>;
}

function bearerToken(request: FastifyRequest) {
  // Node 可能只保留第一个 Authorization，先从原始头确认没有歧义。
  const fields = request.raw.rawHeaders.filter(
    (name, index) => index % 2 === 0 && name.toLowerCase() === 'authorization',
  );

  if (fields.length !== 1) {
    throw new UnauthorizedException();
  }

  const value = request.headers.authorization ?? '';
  const token = /^Bearer +([^,\s]+)$/i.exec(value)?.[1];

  if (!token) {
    throw new UnauthorizedException();
  }

  return token;
}

export async function withBearer<T>(
  request: FastifyRequest,
  reply: FastifyReply,
  authenticate: (token: string) => Promise<T>,
) {
  try {
    return await authenticate(bearerToken(request));
  } catch (error) {
    if (error instanceof UnauthorizedException) {
      reply.header('WWW-Authenticate', 'Bearer');
    }

    throw error;
  }
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionsService) {}

  async canActivate(context: ExecutionContext) {
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    request.session = await withBearer(
      request,
      http.getResponse<FastifyReply>(),
      (token) => this.sessions.restore(token),
    );
    return true;
  }
}
