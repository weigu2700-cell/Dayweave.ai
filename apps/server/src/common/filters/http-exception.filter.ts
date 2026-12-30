import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  type HttpServer,
  HttpStatus,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter<unknown> {
  constructor(private readonly adapter: HttpServer) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const http = host.switchToHttp();

    if (status >= 500) {
      const reason = isHttpException ? '服务端异常' : '未处理的异常';
      http
        .getRequest<FastifyRequest>()
        .log.error({ statusCode: status }, reason);
    }

    const response = http.getResponse<unknown>();

    if (this.adapter.isHeadersSent(response)) {
      this.adapter.end(response);
      return;
    }

    // Exception messages can include request URLs or internal configuration.
    const problem = {
      type: 'about:blank',
      title: STATUS_CODES[status] ?? 'HTTP Error',
      status,
    };
    this.adapter.setHeader(
      response,
      'Content-Type',
      'application/problem+json',
    );
    this.adapter.reply(response, problem, status);
  }
}
