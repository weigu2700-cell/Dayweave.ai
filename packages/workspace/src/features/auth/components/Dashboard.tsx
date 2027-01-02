"use client";

import { Fragment } from "react";
import { useSelectedLayoutSegment } from "@platform/navigation";
import { AccountButtons } from "@/components/AccountPanel";
import { useText } from "@/lib/i18n";
import { Brand } from "@dayweave/ui/web/brand";
import { useRequiredSession } from "../session/SessionProvider";

export function Dashboard({ children }: { children: React.ReactNode }) {
  const segment = useSelectedLayoutSegment();
  const { t } = useText();
  const { logout, busy, message } = useRequiredSession();
  return (
    <main className="mx-auto w-[90%] max-w-[67.5rem] pb-12">
      <header className="flex min-h-16 items-center flex-wrap gap-2 md:min-h-20">
        <Brand />
        <div className="ml-auto flex items-center gap-2"><AccountButtons /></div>
        <button className="bg-transparent px-2" disabled={busy} onClick={logout}>
          {t("signOut")}
        </button>
      </header>
      {message && <p role="alert" className="mb-4">{t(message)}</p>}
      {/* 切换个人和家庭空间时卸载旧页面，避免路由缓存保留私人列表和草稿。 */}
      <Fragment key={segment}>{children}</Fragment>
    </main>
  );
}
