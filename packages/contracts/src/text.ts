import { z } from 'zod';

// PostgreSQL text 不接受 NUL，孤立代理项在 UTF-8 编码时会被替换。
export const validText = z
  .string()
  .refine((name) => !name.includes('\0') && !/[\uD800-\uDFFF]/u.test(name));

export const validName = validText.trim();

// u 按 Unicode 码点计数，[\s\S] 包含换行并兼容 Web 的 ES2017 编译目标。
export const shortText = validName.regex(/^[\s\S]{1,100}$/u);
