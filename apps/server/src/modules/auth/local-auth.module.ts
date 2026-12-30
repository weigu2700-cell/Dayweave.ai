import { generateKeySync } from 'node:crypto';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module.js';
import { Database } from '../../database/database.provider.js';
import { EmailLoginController } from './email-login.controller.js';
import { EmailLoginRepository } from './email-login.repository.js';
import { EmailLoginService } from './email-login.service.js';
import { LocalInbox } from './local-inbox.js';

@Module({
  imports: [DatabaseModule],
  controllers: [EmailLoginController],
  providers: [
    LocalInbox,
    {
      provide: EmailLoginService,
      inject: [Database, LocalInbox],
      useFactory: (database: Database, inbox: LocalInbox) =>
        new EmailLoginService(
          new EmailLoginRepository(database.db),
          generateKeySync('hmac', { length: 256 }),
          (email, code) => inbox.deliver(email, code),
        ),
    },
  ],
})
export class LocalAuthModule {}
