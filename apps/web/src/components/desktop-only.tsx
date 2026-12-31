"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Brand } from "@dayweave/ui/web/brand";
import { LanguagePicker, useText } from "@/lib/i18n/language";

export function DesktopOnly({ children }: { children: ReactNode }) {
  const [narrow, setNarrow] = useState(false);
  const [started, setStarted] = useState(false);

  useLayoutEffect(() => {
    const query = window.matchMedia("(width < 768px)");

    function sync() {
      setNarrow(query.matches);

      if (!query.matches) {
        setStarted(true);
      }
    }

    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  // 首次窄屏不加载会话。缩小桌面时保留已经打开的页面和草稿。
  return <>{started && children}{narrow && createPortal(<Download />, document.body)}</>;
}

function Download() {
  const { t } = useText();
  const gate = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = gate.current!;

    function shield(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopImmediatePropagation();
      }
    }

    dialog.showModal();
    window.addEventListener("keydown", shield, true);

    return () => {
      window.removeEventListener("keydown", shield, true);
      dialog.close();
    };
  }, []);

  return (
    <dialog ref={gate} onCancel={(event) => event.preventDefault()} aria-labelledby="download-title"
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-white text-center text-[#272931] backdrop:bg-white">
      <div className="mx-auto grid min-h-full max-w-md content-center justify-items-center gap-5 p-6">
        <Brand />
        <div className="desk-landscape h-32 w-full rounded-2xl" />
        <h1 id="download-title">{t("downloadApp")}</h1>
        <p className="text-sm leading-6 text-slate-600">{t("appPending")}</p>
        <LanguagePicker />
      </div>
    </dialog>
  );
}
