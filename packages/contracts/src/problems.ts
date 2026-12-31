import { z } from 'zod';

// 仅允许对外公开的业务码。状态和码必须同时匹配，禁止透传内部异常详情。
export const conflictProblem = z.object({
  status: z.literal(409),
  code: z.literal('NOTE_VERSION_CONFLICT'),
});

export type ConflictCode = z.infer<typeof conflictProblem>['code'];
