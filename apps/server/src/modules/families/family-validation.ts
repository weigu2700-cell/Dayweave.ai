import { z } from 'zod';

// PostgreSQL text 不接受 NUL，孤立代理项在 UTF-8 编码时会被替换。
const validName = z
  .string()
  .trim()
  .refine((name) => !name.includes('\0') && !/\p{Surrogate}/u.test(name));

// u 按 Unicode 码点计数，s 保留名称内部的换行。
export const familyName = validName.regex(/^.{1,100}$/su);
export const memberDisplayName = validName.regex(/^.{1,50}$/su);
