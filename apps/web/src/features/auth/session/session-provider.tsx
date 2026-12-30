"use client";

import { createContext, use, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { Brand } from "@/components/ui/brand";
import { routes } from "@/config/routes";
import { useSessionState } from "../hooks/use-session-state";

const SessionContext = createContext<ReturnType<typeof useSessionState> | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const state = useSessionState();

  if (state.session === undefined) {
    return (
      <main className="grid min-h-dvh place-content-center justify-items-center gap-5 p-6 text-center">
        <Brand />
        <p role="status" className="max-w-sm wrap-anywhere">{state.message || "正在恢复登录…"}</p>
        {state.message && <button onClick={() => location.reload()}>重新加载</button>}
      </main>
    );
  }

  // 身份变化时一并卸载路由缓存中的旧表单和家庭数据。
  return (
    <SessionContext key={state.session ? "active" : "guest"} value={state}>
      {children}
    </SessionContext>
  );
}

export function useSession() {
  const state = use(SessionContext);

  if (!state) {
    throw new Error("缺少 SessionProvider");
  }

  return state;
}

export function useRequiredSession() {
  const { session, signOut, logout, busy, message } = useSession();

  if (!session) {
    redirect(routes.login);
  }

  const { token } = session;
  return { token, onExpired: () => signOut(token), logout, busy, message };
}
