import type { UserId } from '@dayweave/contracts/identifiers';
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest } from './session.guard.js';

// 仅用于已通过 SessionGuard 的路由，身份来自服务端恢复的会话。
export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): UserId =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().session.userId,
);
