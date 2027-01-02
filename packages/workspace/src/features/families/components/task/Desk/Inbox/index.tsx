import { Bell, CheckCheck, RefreshCw, X } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";
import { localDay } from "@dayweave/contracts/days";
import type { InboxMessage } from "@dayweave/contracts/notifications";
import { shiftDay } from "@dayweave/core/days";
import { useText } from "@/lib/i18n";
import { MessageRow } from "./MessageRow";

type BellProps = { count?: number; active: boolean; open: () => void };

export function InboxBell({ count, active, open }: BellProps) {
  const { t } = useText();
  const hint = useId();
  const label = t("inboxTitle");
  const description = count === undefined ? undefined : t("inboxCount", { total: count });

  return (
    <button data-inbox-bell aria-expanded={active} aria-controls={active ? "family-inbox" : undefined} className="relative" aria-pressed={active} onClick={open}
      title={description ?? label} aria-label={label} aria-describedby={description ? hint : undefined}>
      <span className="sr-only" id={hint}>{description}</span>
      <Bell aria-hidden size={20} />
      {!!count && <span aria-hidden className="absolute -top-1 -right-1 min-w-4 rounded-full bg-[#bf3252] px-1 text-[10px] leading-4 font-semibold text-[white] ring-2 ring-white">
        {count > 99 ? "99+" : count}
      </span>}
    </button>
  );
}

type InboxProps = {
  family: string;
  close: () => void;
  count?: number;
  items?: InboxMessage[];
  today: string;
  unread: boolean;
  more: boolean;
  loading: boolean;
  error: boolean;
  busy: boolean;
  filter: (unread: boolean) => void;
  retry: () => void;
  next: () => void;
  read: (item: InboxMessage) => void;
  inspect: (item: InboxMessage) => void;
};

function groupMessages(items: InboxMessage[], today: string) {
  const yesterday = shiftDay(today, -1);
  const groups: Record<"today" | "inboxYesterday" | "inboxEarlier", InboxMessage[]> = {
    today: [], inboxYesterday: [], inboxEarlier: [],
  };

  for (const item of items) {
    const day = localDay(new Date(item.createdAt));
    groups[day >= today ? "today" : day === yesterday ? "inboxYesterday" : "inboxEarlier"].push(item);
  }

  return groups;
}

export function Inbox({ family, close, count, items, today, unread, more, loading, error, busy, filter, retry, next, read, inspect }: InboxProps) {
  const { t } = useText();
  const list = useRef<HTMLDivElement>(null);
  const selected = useRef<HTMLButtonElement>(null);
  const marking = useRef<string>(undefined);
  const appendAt = useRef<number>(undefined);
  const groups = groupMessages(items ?? [], today);

  // 手动标为已读会移除当前按钮。优先留在原行或下一行，不抢走已转移的焦点。
  useLayoutEffect(() => {
    if (!marking.current || busy) {
      return;
    }

    if (document.activeElement === document.body) {
      const target = list.current?.querySelector<HTMLButtonElement>(`[data-notification="${marking.current}"] button`);
      (target ?? selected.current)?.focus();
    }

    marking.current = undefined;
  }, [busy, items]);

  // 翻页后从新内容开始阅读。最后一页会移除加载按钮，焦点不能落回页面正文。
  useLayoutEffect(() => {
    if (appendAt.current === undefined || loading) {
      return;
    }

    const active = document.activeElement;

    if (active === document.body || active?.hasAttribute("data-load-more")) {
      const row = list.current?.querySelectorAll<HTMLElement>("[data-notification]")[appendAt.current];
      (row ?? selected.current)?.focus();
    }

    appendAt.current = undefined;
  }, [loading, items]);

  function mark(item: InboxMessage) {
    const index = items?.indexOf(item) ?? -1;
    const keep = !unread && item.status === "pending";
    marking.current = keep ? item.id : items?.[index + 1]?.id ?? item.id;
    read(item);
  }

  return (
    <section aria-label={t("inboxTitle")} className="flex min-h-0 flex-col">
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <div className="mr-auto min-w-0 flex-1">
          <h2 className="text-base font-semibold">{t("inboxTitle")}</h2>
          <p className="truncate text-xs text-muted" title={family}>{family}</p>
        </div>
        <div className="flex rounded-[10px] bg-slate-100 p-0.5">
          {[false, true].map((value) => (
            <button key={String(value)} data-notification-filter ref={value === unread ? selected : null}
              aria-pressed={value === unread} onClick={() => filter(value)}
              className="min-h-8 px-3 text-[13px] text-muted aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:shadow-xs">
              {t(value ? "inboxUnread" : "inboxAll")}
              {value && !!count && <span aria-hidden className="ml-1 text-pine tabular-nums">{count}</span>}
            </button>
          ))}
        </div>
        <button className="size-8 text-muted" aria-label={t("close")} onClick={close}><X size={16} /></button>
      </header>
      <div ref={list} key={String(unread)} className="min-h-0 overflow-y-auto overscroll-contain">
        {error ? (
          <div role="alert" className="flex flex-wrap items-center justify-center gap-3 rounded-xl bg-rose-50 p-5">
            {t("inboxError")}
            <button className="min-h-8 gap-1.5 px-2 font-medium" disabled={loading} onClick={retry}>
              <RefreshCw size={15} aria-hidden />{t("inboxRetry")}
            </button>
          </div>
        ) : !items ? (
          <p role="status" className="p-8 text-center">{t("loading")}</p>
        ) : items.length === 0 ? (
          <div role="status" className="flex flex-col items-center gap-3 py-9 text-muted">
            <span className="grid size-12 place-items-center rounded-full bg-mint text-pine">
              {unread ? <CheckCheck aria-hidden /> : <Bell aria-hidden />}
            </span>
            {t(unread ? "inboxCaughtUp" : "inboxEmpty")}
          </div>
        ) : (
          <>
            {(["today", "inboxYesterday", "inboxEarlier"] as const).map((key) => groups[key].length > 0 && (
              <div key={key} className="border-b border-line last:border-0">
                <h3 className="sticky top-0 z-1 bg-slate-50 px-4 py-1.5 text-xs font-medium text-muted">{t(key)}</h3>
                <div className="divide-y divide-line">
                  {groups[key].map((item) => (
                    <MessageRow key={item.id} item={item} today={today} busy={busy} read={mark} inspect={inspect} />
                  ))}
                </div>
              </div>
            ))}
            {more && <button data-load-more aria-disabled={loading} onClick={() => {
              if (!loading) {
                appendAt.current = items.length;
                next();
              }
            }} className="w-full min-h-10 px-4 text-sm font-medium text-pine">
              {t(loading ? "loading" : "inboxMore")}
            </button>}
          </>
        )}
      </div>
    </section>
  );
}
