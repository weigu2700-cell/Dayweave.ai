import { Injectable } from '@nestjs/common';
import type { UserId } from '@dayweave/contracts/identifiers';
import { projectPlan, type PlanSharing } from '@dayweave/contracts/personal-plans';
import { and, desc, eq, isNull, ne } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { Database } from '../../database/database.provider.js';
import { families, familyMembers as sender, users } from '../../database/schema/families.js';
import { personalPlans as plans, planShares as shares } from '../../database/schema/personal-plans.js';
import { fields } from './personal-plans.service.js';

const recipient = alias(sender, 'recipient');
const present = and(isNull(sender.removedAt), isNull(recipient.removedAt));
const source = { familyName: families.name, senderName: sender.displayName };

@Injectable()
export class PlanSharesQuery {
  constructor(private readonly database: Database) {}

  list(user: UserId): Promise<PlanSharing> {
    // 同一快照内读取计划版本、授权和名单，避免用新版本确认旧的分享范围。
    return this.database.db.transaction(async (tx) => {
      const people = await tx.select({
        ...source, familyId: families.id, senderId: sender.id,
        recipientId: recipient.id, recipientName: recipient.displayName,
      }).from(sender)
        .innerJoin(families, eq(families.id, sender.familyId))
        .innerJoin(recipient, eq(recipient.familyId, sender.familyId))
        .innerJoin(users, eq(users.id, recipient.userId))
        .where(and(present, eq(sender.userId, user), ne(users.id, user)))
        .orderBy(families.name, sender.id, recipient.displayName, recipient.id);

      const own = await tx.select(fields).from(plans)
        .where(and(eq(plans.userId, user), isNull(plans.trashedAt)))
        .orderBy(desc(plans.createdAt), desc(plans.planId));
      const sent = await tx.select().from(shares).where(eq(shares.userId, user));
      const active = new Map(people.map((person) => [person.recipientId, person.senderId]));
      const grants = new Map<string, PlanSharing['plans'][number]['grants']>();

      for (const { planId, recipientId, senderId, scope } of sent) {
        if (active.get(recipientId) === senderId) {
          const list = grants.get(planId) ?? [];
          list.push({ recipientId, scope });
          grants.set(planId, list);
        }
      }

      // 两端都绑定本次成员身份。重入后即使账号相同，旧的成员 ID 也不会再匹配。
      const incoming = await tx.select({
        ...source, scope: shares.scope,
        title: plans.title, date: plans.date, time: plans.time, completed: plans.completed,
      }).from(shares)
        .innerJoin(families, eq(families.id, shares.familyId))
        .innerJoin(sender, and(eq(sender.id, shares.senderId), eq(sender.userId, shares.userId)))
        .innerJoin(users, eq(users.id, sender.userId))
        .innerJoin(recipient, eq(recipient.id, shares.recipientId))
        .innerJoin(plans, and(eq(plans.userId, shares.userId), eq(plans.planId, shares.planId)))
        .where(and(present, eq(recipient.userId, user), eq(users.status, 'active'), isNull(plans.trashedAt)))
        .orderBy(families.name, sender.displayName, shares.planId);

      return {
        people,
        plans: own.map((plan) => ({ ...plan, trashedAt: null, grants: grants.get(plan.planId) ?? [] })),
        received: incoming.map((item) => projectPlan(item, item, item.scope)).filter((item) => item !== null),
      };
    }, { isolationLevel: 'repeatable read', accessMode: 'read only' });
  }
}
