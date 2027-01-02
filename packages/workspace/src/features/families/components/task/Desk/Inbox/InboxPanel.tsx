import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

type Props = { children: ReactNode; suspended: boolean; close: () => void };

export function InboxPanel({ children, suspended, close }: Props) {
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    panel.current?.querySelector<HTMLButtonElement>("[data-notification-filter][aria-pressed=true]")?.focus();
  }, []);

  useEffect(() => {
    if (suspended) {
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;

    function dismiss(event: Event) {
      const target = event.target;

      if (target instanceof Element && !panel.current?.contains(target) && !target.closest("[data-inbox-bell]")) {
        close();
      }
    }

    document.addEventListener("pointerdown", dismiss, { signal });
    document.addEventListener("focusin", dismiss, { signal });
    return () => controller.abort();
  }, [suspended, close]);

  return (
    <div ref={panel} id="family-inbox" onKeyDown={(event) => {
      if (!suspended && event.key === "Escape") {
        event.stopPropagation();
        close();
        document.querySelector<HTMLButtonElement>("[data-inbox-bell]")?.focus();
      }
    }} className="fixed top-3 left-[62px] z-10 flex max-h-[calc(100dvh-24px)] w-[min(530px,calc(100vw-74px))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_12px_50px_#0f172a26,0_2px_8px_#0f172a10]">
      {children}
    </div>
  );
}
