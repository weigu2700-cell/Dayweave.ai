import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { environmentSchema } from './environment.js';

@Module({
  imports: [ConfigModule.forRoot({ validationSchema: environmentSchema })],
  controllers: [AppController],
})
export class AppModule {}
