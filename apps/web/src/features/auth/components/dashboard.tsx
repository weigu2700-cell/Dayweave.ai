"use client";

import { Brand } from "@dayweave/ui/web/brand";
import { useRequiredSession } from "../session/session-provider";

export function Dashboard({ children }: { children: React.ReactNode }) {
  const { logout, busy, message } = useRequiredSession();
  return (
    <main className="mx-auto w-[90%] max-w-[67.5rem] pb-12">
      <header className="flex min-h-16 items-center justify-between gap-2 md:min-h-20">
        <Brand />
        <button className="bg-transparent px-2" disabled={busy} onClick={logout}>
          退出登录
        </button>
      </header>
      {message && <p role="alert" className="mb-4">{message}</p>}
      {children}
    </main>
  );
}
