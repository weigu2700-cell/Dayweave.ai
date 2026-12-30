import assert from 'node:assert/strict';
import { generateKeySync } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { eq, sql } from 'drizzle-orm';
import { emailCodes } from '../src/database/schema/email-codes.js';
import { Database } from '../src/database/database.provider.js';
import { users } from '../src/database/schema/families.js';
import { SessionsModule } from '../src/modules/sessions/sessions.module.js';
import { SessionsService } from '../src/modules/sessions/sessions.service.js';
import { FamiliesModule } from '../src/modules/families/families.module.js';
import { FamiliesService } from '../src/modules/families/core/families.service.js';
import { EmailLoginService } from '../src/modules/auth/email-login.service.js';
import { EmailLoginRepository } from '../src/modules/auth/email-login.repository.js';
import { withFamilySchema } from './fixtures/family-schema.js';

it('uses verified accounts across devices, family boundaries, logout and disable', () =>
  withFamilySchema(async (db) => {
    const module = await Test.createTestingModule({
      imports: [SessionsModule, FamiliesModule],
    })
      .overrideProvider(Database)
      .useValue({ db })
      .compile();

    try {
      const service = module.get(SessionsService);
      const families = module.get(FamiliesService);
      const messages = new Map<string, string>();

      const login = new EmailLoginService(
        new EmailLoginRepository(db),
        generateKeySync('hmac', { length: 256 }),
        async (email, code) => {
          messages.set(email, code);
        },
      );

      const signIn = async (email: string) => {
        messages.delete(email);
        await login.requestCode(email);
        const code = messages.get(email);
        assert(code);
        return login.signIn({ email, code });
      };

      const web = await signIn('first@example.test');
      expect(Object.keys(web).sort()).toEqual(['expiresAt', 'token']);
      const owner = await service.restore(web.token);
      expect(owner.expiresAt).toEqual(web.expiresAt);
      // 在测试库模拟重发间隔已经过去，第二台设备必须重新验证邮箱。
      await db.update(emailCodes).set({
        sentAt: sql`statement_timestamp() - interval '60 seconds'`,
      });
      const phone = await signIn('first@example.test');
      expect(phone.token).not.toBe(web.token);
      const second = await signIn('second@example.test');
      const other = await service.restore(second.token);
      expect(await db.$count(users)).toBe(2);
      const family = await families.createFamily(owner.userId, {
        name: '甲',
        displayName: '负责人',
      });
      const onPhone = await service.restore(phone.token);
      expect(onPhone.userId).toBe(owner.userId);
      expect(
        await families.getFamily(onPhone.userId, family.familyId),
      ).toMatchObject(family);
      await expect(
        families.getFamily(other.userId, family.familyId),
      ).rejects.toMatchObject({ status: 404 });
      await service.logout(web.token);
      await expect(service.restore(web.token)).rejects.toMatchObject({
        status: 401,
      });
      expect((await service.restore(phone.token)).userId).toBe(owner.userId);
      await db
        .update(users)
        .set({ status: 'disabled' })
        .where(eq(users.id, owner.userId));
      await expect(service.restore(phone.token)).rejects.toMatchObject({
        status: 401,
      });
      expect(await service.restore(second.token)).toEqual(other);
    } finally {
      await module.close();
    }
  }));
