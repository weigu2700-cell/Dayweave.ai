import type { FastifyInstance } from 'fastify';

export function registerRequestLogging(server: FastifyInstance) {
  server.addHook('onRequest', async (request, reply) => {
    reply.header('X-Request-ID', request.id);
  });

  server.addHook('onResponse', async (request, reply) => {
    // Fastify binds reqId to request.log. Never fall back to the raw URL.
    request.log.info(
      {
        method: request.method,
        route: request.routeOptions.url ?? '未匹配',
        statusCode: reply.statusCode,
        durationMs: reply.elapsedTime,
      },
      '请求完成',
    );
  });
}
