import type { PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';
import { parseRequest } from '../parse-request.js';

// Nest 的 StandardSchemaValidationPipe 会先删除 prototype 等字段，严格契约需要拒绝这些额外字段。
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    return parseRequest(this.schema, value);
  }
}
