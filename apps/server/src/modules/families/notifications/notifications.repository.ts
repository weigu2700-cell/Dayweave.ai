import type { FamilyId, MemberId } from '@dayweave/contracts/identifiers';
import type { NotificationPage } from '@dayweave/contracts/notifications';
import { NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { familyNotifications as messages, familyTasks as tasks, familyMembers as actors } from '../../../database/schema/families.js';
import type { InboxQuery } from './notifications.controller.js';

function visible(family: FamilyId, member: MemberId) {
  return and(
    eq(messages.familyId, family), eq(messages.recipientId, member),
    eq(tasks.familyId, family), isNull(tasks.deletedAt),
    or(isNull(messages.closedAt), sql`${messages.closedAt} > now() - interval '720 hours'`),
  );
}

export class NotificationsRepository {
  constructor(private readonly db: NodePgDatabase) {}

  async list(family: FamilyId, member: MemberId, options: InboxQuery): Promise<NotificationPage> {
    const { cursor, filter, limit } = options;
    // 旧版桌面端严格校验交接消息，列表与未读数必须使用同一兼容范围。
    const scope = and(visible(family, member),
      options.include ? undefined : inArray(messages.kind, ['request', 'accepted', 'rejected']));
    const joinTask = eq(tasks.taskId, messages.taskId);
    const unread = isNull(messages.readAt);
    const page = this.db.select({
      id: messages.id, taskId: messages.taskId, title: tasks.title, actorName: actors.displayName,
      assigneeId: tasks.assigneeId, date: tasks.date, time: tasks.time, endTime: tasks.endTime, kind: messages.kind, status: messages.status,
      requestVersion: messages.requestVersion, taskVersion: tasks.version,
      createdAt: messages.createdAt, readAt: messages.readAt,
    }).from(messages).innerJoin(tasks, joinTask)
      .innerJoin(actors, and(eq(actors.familyId, family), eq(actors.id, messages.actorId)))
      .where(and(scope, filter === 'unread' ? unread : undefined,
        cursor && sql`(${messages.createdAt}, ${messages.id}) < (${cursor[0]}::timestamptz, ${cursor[1]}::uuid)`))
      .orderBy(desc(messages.createdAt), desc(messages.id)).limit(limit + 1).as('page');
    const totals = this.db.select({ value: count().as('unread_count') }).from(messages)
      .innerJoin(tasks, joinTask).where(and(scope, unread)).as('totals');
    // 同一个数据库快照读取列表与角标，翻到空页也能返回未读总数。
    const result = await this.db.select()
      .from(totals).leftJoin(page, sql`true`).orderBy(desc(page.createdAt), desc(page.id));
    const rows = result.flatMap(({ page }) => page ? [page] : []);
    const items = rows.slice(0, limit).map(({ assigneeId, endTime, ...row }) => ({
      ...row, ...(options.include && { endTime, responsible: assigneeId === member }),
      createdAt: row.createdAt.toISOString(), readAt: row.readAt?.toISOString() ?? null,
    }));
    const last = items.at(-1);
    return {
      items, unreadCount: result[0]?.totals.value ?? 0,
      nextCursor: last && rows.length > limit ? `${last.createdAt}_${last.id}` : null,
    };
  }

  async read(family: FamilyId, member: MemberId, id: string) {
    const target = and(eq(messages.id, id), visible(family, member));
    const [row] = await this.db.update(messages)
      .set({ readAt: sql`coalesce(${messages.readAt}, statement_timestamp())` })
      .from(tasks).where(and(target, eq(tasks.taskId, messages.taskId)))
      .returning({ id: messages.id, readAt: messages.readAt });

    if (!row?.readAt) {
      throw new NotFoundException();
    }

    return { id: row.id, readAt: row.readAt.toISOString() };
  }
}
