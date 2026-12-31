import { acceptFamilyInvitationResponseSchema } from '@dayweave/contracts';
import { randomUUID } from 'node:crypto';
import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { tap } from 'rxjs';

// 本机单进程通知。游标只用于补上两次订阅之间的变更，不携带家庭内容。
@Injectable()
export class FamilyChanges {
  private readonly initial = randomUUID();
  private readonly revisions = new Map<string, string>();
  private readonly waiting = new Map<string, Set<() => void>>();

  revision(id: string) {
    return this.revisions.get(id) ?? this.initial;
  }

  publish(id: string) {
    this.revisions.set(id, randomUUID());
    this.waiting.get(id)?.forEach((wake) => wake());
  }

  wait(id: string, reply: FastifyReply) {
    const listeners = this.waiting.get(id) ?? new Set<() => void>();
    this.waiting.set(id, listeners);

    return new Promise<void>((resolve) => {
      const wake = () => {
        clearTimeout(timeout);
        reply.raw.off('close', wake);
        listeners.delete(wake);

        if (!listeners.size) {
          this.waiting.delete(id);
        }

        resolve();
      };

      const timeout = setTimeout(wake, 20_000);
      listeners.add(wake);
      reply.raw.once('close', wake);

      if (reply.raw.destroyed) {
        wake();
      }
    });
  }
}

// 仅挂在影响家庭桌面的控制器上，成功提交后才能通知。
@Injectable()
export class NotifyFamily implements NestInterceptor {
  constructor(private readonly changes: FamilyChanges) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<FastifyRequest<{ Params: { familyId?: string } }>>();

    if (request.method === 'GET' || request.method === 'HEAD') {
      return next.handle();
    }

    return next.handle().pipe(tap((result: unknown) => {
      // 接受邀请的路径中没有家庭 ID，使用事务返回的家庭。
      const id = request.params.familyId ?? acceptFamilyInvitationResponseSchema.safeParse(result).data?.familyId;

      if (id) {
        this.changes.publish(id.toLowerCase());
      }
    }));
  }
}
