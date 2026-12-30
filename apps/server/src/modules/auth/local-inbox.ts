import { Logger, type OnModuleDestroy } from '@nestjs/common';
import { mkdtempSync } from 'node:fs';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export class LocalInbox implements OnModuleDestroy {
  readonly directory = mkdtempSync(join(tmpdir(), 'dayweave-inbox-'));

  constructor() {
    Logger.log(`本机测试收件箱目录 ${this.directory}`, LocalInbox.name);
  }

  // 仅接收服务端已校验的 ASCII 测试邮箱。最长 254 字节，不追加扩展名。
  deliver(email: string, code: string) {
    return writeFile(join(this.directory, email), code, { mode: 0o600 });
  }

  onModuleDestroy() {
    return rm(this.directory, { recursive: true, force: true });
  }
}
