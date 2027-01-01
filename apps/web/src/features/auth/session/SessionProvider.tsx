"use client";

import { AccountProvider } from "@/components/AccountPanel";
import { LanguagePicker, useText } from "@/lib/i18n";
import { createContext, use, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { redirect } from "next/navigation";
import { Brand } from "@dayweave/ui/web/brand";
import { routes } from "@/config/routes";
import { useSessionState } from "../hooks/useSessionState";

const SessionContext = createContext<ReturnType<typeof useSessionState> | null>(null);

const Preview = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DESK_PREVIEW === "1"
  ? dynamic(() => import("../../../../test/fixtures/desk-preview").then((module) => module.Preview))
  : null;

export function SessionProvider({ children }: { children: ReactNode }) {
  return Preview ? <AccountProvider expire={() => {}}><Preview /></AccountProvider> : <SessionBoundary>{children}</SessionBoundary>;
}

function SessionBoundary({ children }: { children: ReactNode }) {
  const { t } = useText();
  const state = useSessionState();

  if (state.session === undefined) {
    return (
      <main className="grid min-h-dvh place-content-center justify-items-center gap-5 p-6 text-center">
        <Brand />
        <p role="status" className="max-w-sm wrap-anywhere">{state.message ? t(state.message) : t("restoring")}</p>
        {state.message && <LanguagePicker />}
        {state.message && <button onClick={() => location.reload()}>{t("reload")}</button>}
      </main>
    );
  }

  // 身份变化时一并卸载路由缓存中的旧表单和家庭数据。
  return (
    <SessionContext key={state.session ? "active" : "guest"} value={state}>
      {state.session ? (
        <AccountProvider token={state.session.token} expire={() => state.signOut(state.session?.token ?? null)}>
          {children}
        </AccountProvider>
      ) : children}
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
