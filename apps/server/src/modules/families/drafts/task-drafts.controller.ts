import { generateTaskDraftRequestSchema, taskAdjustmentRequestSchema } from '@dayweave/contracts';
import {
  BadRequestException,
  Controller,
  Param,
  Post,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../../../config/environment.js';
import {
  type AuthenticatedRequest,
  SessionGuard,
} from '../../auth/session.guard.js';
import { FamiliesService } from '../core/families.service.js';
import { generateTaskAdjustment, generateTaskDraft } from './local-task-model.js';

const request = generateTaskDraftRequestSchema.or(taskAdjustmentRequestSchema);

@Controller('families/:familyId/task-drafts')
@UseGuards(SessionGuard)
export class TaskDraftsController {
  constructor(
    private readonly families: FamiliesService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  @Post()
  async generate(
    @Req() req: AuthenticatedRequest,
    @Param('familyId') family: string,
  ) {
    const input = request.safeParse(req.body);

    if (!input.success) {
      throw new BadRequestException();
    }

    await this.families.getFamily(req.session.userId, family);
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
