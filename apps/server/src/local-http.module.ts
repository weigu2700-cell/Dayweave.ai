import { Module } from '@nestjs/common';
import { LocalAuthModule } from './modules/auth/local-auth.module.js';
import { FamiliesHttpModule } from './modules/families/families-http.module.js';

// 登录与家庭路由共用本机联调开关，内部服务可独立使用。
@Module({ imports: [LocalAuthModule, FamiliesHttpModule] })
export class LocalHttpModule {}
