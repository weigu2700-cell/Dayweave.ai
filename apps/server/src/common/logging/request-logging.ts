import type {
  FastifyError,
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from 'fastify';
import { httpProblem } from '../filters/http-exception.filter.js';

function logCompletion(
  request: FastifyRequest,
  reply: FastifyReply,
  durationMs: number,
) {
  const { statusCode } = reply;
  const level =
    statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';

  // reqId 由 Fastify 绑定。未匹配路由不能回退到可能含有用户输入的原始 URL。
  request.log[level](
    {
      method: request.method,
      route: request.routeOptions.url ?? '未匹配',
      statusCode,
      durationMs,
    },
    '请求完成',
  );
}

export function registerRequestLogging(server: FastifyInstance) {
  server.addHook('onRequest', async (request, reply) => {
    reply.header('X-Request-ID', request.id);
  });

  server.addHook('onResponse', async (request, reply) => {
    logCompletion(request, reply, reply.elapsedTime);
  });
}

// URL 解码和参数长度错误发生在路由匹配前，不会执行常规请求钩子。
export function handleRoutingError(
  error: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const start = performance.now();
  const status = error.statusCode ?? 500;

  reply.raw.once('finish', () => {
    logCompletion(request, reply, performance.now() - start);
  });

  reply
    .header('X-Request-ID', request.id)
    .type('application/problem+json')
    .code(status)
    .send(httpProblem(status));
}
