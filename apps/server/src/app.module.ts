import { Module } from '@nestjs/common';
import { ConditionalModule, ConfigModule } from '@nestjs/config';
import { environmentSchema } from './config/environment.js';
import { LocalAuthModule } from './modules/auth/local-auth.module.js';
import { FamiliesModule } from './modules/families/families.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { SessionsModule } from './modules/sessions/sessions.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ validationSchema: environmentSchema }),
    ConditionalModule.registerWhen(
      LocalAuthModule,
      (env) => env.LOCAL_AUTH === 'true',
      { debug: false },
    ),
    SessionsModule,
    FamiliesModule,
    HealthModule,
  ],
})
export class AppModule {}
