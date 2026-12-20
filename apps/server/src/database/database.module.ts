import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Database } from './database.provider.js';

@Module({
  imports: [ConfigModule],
  providers: [Database],
  exports: [Database],
})
export class DatabaseModule {}
