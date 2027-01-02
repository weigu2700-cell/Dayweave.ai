import { useEffect, useRef, useState } from "react";
import { createNotificationApi } from "@dayweave/api-client/notifications";
import { needsFamilyAccessCheck } from "@dayweave/api-client/access";
import type { FamilyId } from "@dayweave/contracts/identifiers";
import type { InboxMessage, NotificationPage } from "@dayweave/contracts/notifications";
import { request, ApiError } from "@/lib/api/client";

export function useInbox(token: string, family: FamilyId, deny: (error: ApiError) => Promise<void>) {
  const api = createNotificationApi(request, token, family);
  const [page, setPage] = useState<NotificationPage>();
  const [unread, setUnread] = useState(false);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const pages = useRef(1);
  const mode = useRef(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
      pending.current?.abort();
    };
  }, []);

  async function fail(cause: unknown) {
    setPage(undefined);
    setError(true);

    if (needsFamilyAccessCheck(cause)) {
      await deny(cause);
    }
  }

  async function refresh(append = false) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setLoading(true);

    try {
      // 后台同步保留已展开的页数，同时重新核对已读、撤回和不可见记录。
      const previous = append ? page : undefined;
      const rows = new Map(previous?.items.map((item) => [item.id, item]));
      let cursor = previous?.nextCursor;
      let depth = previous ? pages.current : 0;
      const target = previous ? depth + 1 : pages.current;

      while (depth < target) {
        const result = await api.list(mode.current, cursor ?? undefined, signal);

        if (signal.aborted) {
          return;
        }

        depth++;

        for (const item of result.items) {
          rows.set(item.id, item);
        }

        cursor = result.nextCursor;

        if (!cursor || depth === target) {
          pages.current = depth;
          setPage({ ...result, items: [...rows.values()] });
          setError(false);
          return;
        }
      }
    } catch (cause) {
      if (!signal.aborted) {
        await fail(cause);
      }
    } finally {
      if (!signal.aborted) {
        setLoading(false);
      }
    }
  }

  // 关闭后只同步首屏，避免每次轮询都重读曾经展开的全部历史。
  function collapse() {
    if (pages.current > 1 || (loading && page?.nextCursor)) {
      pages.current = 1;
      setPage(undefined);
      void refresh();
    }
  }

  function filter(value: boolean) {
    if (mode.current !== value) {
      mode.current = value;
      pages.current = 1;
      setPage(undefined);
      setUnread(value);
      void refresh();
    }
  }

  async function read(item: InboxMessage) {
    if (item.readAt || busy) {
      return;
    }

    setBusy(true);

    try {
      await api.read(item.id);

      if (alive.current) {
        await refresh();
      }
    } catch (cause) {
      if (alive.current) {
        // 记事被回收也会返回 404，重新核对收件箱，不能直接丢弃家庭草稿。
        if (cause instanceof ApiError && cause.status === 404) {
          await refresh();
        } else {
          pending.current?.abort();
          setLoading(false);
          await fail(cause);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return {
    count: page?.unreadCount, items: page?.items, more: !!page?.nextCursor, unread,
    error, busy, loading, filter, collapse, read, next: () => refresh(true), retry: () => refresh(),
  };
}
