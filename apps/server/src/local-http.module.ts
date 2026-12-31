import { PersonalGoalsController } from './modules/personal-goals/personal-goals.controller.js';
import { PersonalGoalsService } from './modules/personal-goals/personal-goals.service.js';
import { Module } from '@nestjs/common';
import { LocalAuthModule } from './modules/auth/local-auth.module.js';
import { FamiliesHttpModule } from './modules/families/families-http.module.js';
import { DatabaseModule } from './database/database.module.js';
import { SessionsModule } from './modules/sessions/sessions.module.js';
import { PlanSharesController } from './modules/personal-plans/plan-shares.controller.js';
import { PlanSharesQuery } from './modules/personal-plans/plan-shares.query.js';
import { PersonalPlansController } from './modules/personal-plans/personal-plans.controller.js';
import { PersonalPlansService } from './modules/personal-plans/personal-plans.service.js';

// 登录、家庭和个人计划仅在本机联调开关开启时注册。
@Module({
  imports: [LocalAuthModule, FamiliesHttpModule, DatabaseModule, SessionsModule],
  controllers: [PersonalGoalsController, PersonalPlansController, PlanSharesController],
  providers: [PersonalGoalsService, PersonalPlansService, PlanSharesQuery],
})
export class LocalHttpModule {}
