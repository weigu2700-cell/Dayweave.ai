import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { environmentSchema } from './config/environment.js';
import { FamiliesModule } from './modules/families/families.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { SessionsModule } from './modules/sessions/sessions.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ validationSchema: environmentSchema }),
    SessionsModule,
    FamiliesModule,
    HealthModule,
  ],
})
export class AppModule {}
