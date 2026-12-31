import { BusinessConflictException } from '../errors/business-conflict.exception.js';
import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  type HttpServer,
  HttpStatus,
} from '@nestjs/common';

export function httpProblem(status: number) {
  return {
    type: 'about:blank',
    title: STATUS_CODES[status] ?? 'HTTP Error',
    status,
  };
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter<unknown> {
  constructor(private readonly adapter: HttpServer) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const response = host.switchToHttp().getResponse<unknown>();

    if (this.adapter.isHeadersSent(response)) {
      this.adapter.end(response);
      return;
    }

    // Exception messages can include request URLs or internal configuration.
    this.adapter.setHeader(
      response,
      'Content-Type',
      'application/problem+json',
    );
    const problem = httpProblem(status);
    const body = exception instanceof BusinessConflictException
      ? { ...problem, code: exception.code }
      : problem;
    this.adapter.reply(response, body, status);
  }
}
