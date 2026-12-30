"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/http/client";
import { restore, revokeSession, type Session } from "@/features/auth/api/session";
import { Workspace } from "@/features/families/components/workspace";
import { Login } from "@/features/auth/components/login";

const key = "dayweave.session";

export default function Home() {
  const activeToken = useRef<string | null>(null);
  const [session, setSession] = useState<Session | null>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  function signIn(next: Session) {
    sessionStorage.setItem(key, next.token);
    activeToken.current = next.token;
    setSession(next);
  }

  function signOut(token: string | null) {
    // 迟到的退出响应只能清理发起请求的会话，浏览器存储可能已被清空。
    if (activeToken.current !== token) return;
    activeToken.current = null;
    try {
      sessionStorage.removeItem(key);
    } catch {
      // 存储权限可能已撤回，仍需立即清空页面身份。
    }
    setSession(null);
    setMessage("");
  }

  useEffect(() => {
    let active = true;
    async function resume() {
      if (location.origin !== "http://localhost:3000") {
        setMessage("请从 http://localhost:3000 打开本机工作区。");
        return;
      }
      try {
        const token = sessionStorage.getItem(key);
        const current = token ? await restore(token) : null;
        if (!active) return;
        activeToken.current = token;
        setSession(current);
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) signOut(null);
        else setMessage("暂时无法恢复登录，请检查本机服务和浏览器存储。");
      }
    }
    void resume();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    const timeout = setTimeout(() => signOut(session.token), Date.parse(session.expiresAt) - Date.now());
    return () => clearTimeout(timeout);
  }, [session]);

  async function logout() {
    if (!session) return;
    setBusy(true);
    try {
      await revokeSession(session.token);
      signOut(session.token);
    } catch (error) {
      if (activeToken.current !== session.token) return;
      if (error instanceof ApiError && error.status === 401) signOut(session.token);
      else setMessage("未能退出，请检查本机服务后重试。");
    } finally {
      setBusy(false);
    }
  }

  if (session === null) return <Login onLogin={signIn} />;
  if (!session) return (
    <main className="grid min-h-dvh place-content-center gap-4">
      <p role="status">{message || "正在恢复登录…"}</p>
      {message && <button onClick={() => location.reload()}>重新加载</button>}
    </main>
  );

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <header className="mb-6 flex items-center justify-between">
        <strong className="brand">DayWeave.ai</strong>
        <button disabled={busy} onClick={logout}>退出登录</button>
      </header>
      {message && <p role="alert">{message}</p>}
      <Workspace token={session.token} onExpired={() => signOut(session.token)} />
    </main>
  );
}
