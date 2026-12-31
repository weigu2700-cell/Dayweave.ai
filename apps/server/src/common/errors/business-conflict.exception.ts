import type { ConflictCode } from '@dayweave/contracts/problems';
import { ConflictException } from '@nestjs/common';

export class BusinessConflictException extends ConflictException {
  constructor(readonly code: ConflictCode) {
    super();
  }
}
