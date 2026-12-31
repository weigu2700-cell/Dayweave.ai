import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { parseRequest } from './parse-request.js';
import { ZodValidationPipe } from './pipes/zod-validation.pipe.js';

const schema = z.strictObject({ name: z.string().trim() });
const pipe = new ZodValidationPipe(schema);

it('returns the transformed value in services and pipes', () => {
  const input = { name: ' 小满 ' };
  expect(parseRequest(schema, input)).toEqual({ name: '小满' });
  expect(pipe.transform(input)).toEqual({ name: '小满' });
});

it('rejects extra fields without passing schema errors to the client', () => {
  const input = { name: '小满', prototype: 'unexpected' };
  expect(() => parseRequest(schema, input)).toThrow(new BadRequestException());
  expect(() => pipe.transform(input)).toThrow(new BadRequestException());
});
