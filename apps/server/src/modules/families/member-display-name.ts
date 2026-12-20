import { z } from 'zod';

// 按码点计数，排除 UTF-8 无法保真的孤立代理项和 PostgreSQL text 不接受的 NUL。
export const memberDisplayName = z
  .string()
  .trim()
  .regex(/^[^\p{Surrogate}]{1,50}$/u)
  .refine((name) => !name.includes('\0'));
