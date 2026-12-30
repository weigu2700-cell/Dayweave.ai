"use client";

import { useRequiredSession } from "../session/session-provider";

export function Dashboard({ children }: { children: React.ReactNode }) {
  const { logout, busy, message } = useRequiredSession();
  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <header className="mb-6 flex items-center justify-between">
        <strong className="brand">DayWeave.ai</strong>
        <button disabled={busy} onClick={logout}>退出登录</button>
      </header>
      {message && <p role="alert">{message}</p>}
      {children}
    </main>
  );
}
