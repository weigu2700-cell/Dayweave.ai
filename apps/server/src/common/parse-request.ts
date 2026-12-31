import { BadRequestException } from '@nestjs/common';
import type { output, ZodType } from 'zod';

export function parseRequest<S extends ZodType>(schema: S, value: unknown): output<S> {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw new BadRequestException();
  }

  return result.data;
}
