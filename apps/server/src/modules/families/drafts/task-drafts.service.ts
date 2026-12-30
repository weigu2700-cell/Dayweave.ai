import type { UserId } from '@dayweave/contracts/identifiers';
import {
  generateTaskDraftRequestSchema,
  taskAdjustmentRequestSchema,
} from '@dayweave/contracts';
import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../../config/environment.js';
import { FamiliesService } from '../core/families.service.js';
import { generateTaskAdjustment, generateTaskDraft } from './local-task-model.js';

const request = generateTaskDraftRequestSchema.or(taskAdjustmentRequestSchema);

@Injectable()
export class TaskDraftsService {
  constructor(
    private readonly families: FamiliesService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async generate(userId: UserId, family: string, body: unknown) {
    const input = request.safeParse(body);

    if (!input.success) {
      throw new BadRequestException();
    }

    await this.families.getFamily(userId, family);
    const model = this.config.get('LOCAL_AI_MODEL', { infer: true });
    const port = this.config.get('LOCAL_AI_PORT', { infer: true }) ?? 8080;

    if (!model) {
      throw new ServiceUnavailableException();
    }

    try {
      const { text, today } = input.data;
      const generate = 'kind' in input.data ? generateTaskAdjustment : generateTaskDraft;
      return await generate(model, port, text, today);
    } catch {
      // 模型错误可能含输入原文，不能返回给客户端或写入日志。
      throw new ServiceUnavailableException();
    }
  }
}
