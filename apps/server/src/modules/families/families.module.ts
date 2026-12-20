import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { FamiliesService } from './families.service.js';

@Module({
  imports: [DatabaseModule],
  providers: [FamiliesService],
})
export class FamiliesModule {}
