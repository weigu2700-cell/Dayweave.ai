import { localOrigin } from "@/config/local-http";
import type { Message } from "@/lib/i18n/messages";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/http/client";
import { restore, revokeSession, type Session } from "@/features/auth/api/session";

const key = "dayweave.session";

export function useSessionState() {
  const activeToken = useRef<string | null>(null);
  const [session, setSession] = useState<Session | null>();
  const [message, setMessage] = useState<Message | "">("");
  const [busy, setBusy] = useState(false);

  function signIn(next: Session) {
    sessionStorage.setItem(key, next.token);
    activeToken.current = next.token;
    setSession(next);
  }

  function signOut(token: string | null) {
    // 迟到的退出响应只能清理发起请求的会话，浏览器存储可能已被清空。
    if (activeToken.current !== token) {
      return;
    }

    activeToken.current = null;

    try {
      sessionStorage.removeItem(key);
    } catch {
      // 存储权限可能已撤回，仍需立即清空页面身份。
    }

    setBusy(false);
    setSession(null);
    setMessage("");
  }

  useEffect(() => {
    let active = true;

    async function resume() {
      if (location.origin !== localOrigin) {
        setMessage("wrongHost");
        return;
      }

      try {
        const token = sessionStorage.getItem(key);
        const current = token ? await restore(token) : null;

        if (!active) {
          return;
        }

        activeToken.current = token;
        setSession(current);
      } catch (error) {
        if (!active) {
          return;
        }

        if (error instanceof ApiError && error.status === 401) {
          signOut(null);
        } else {
          setMessage("restoreFailed");
        }
      }
    }

    void resume();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!session) {
      return;
    }

    const timeout = setTimeout(() => signOut(session.token), Date.parse(session.expiresAt) - Date.now());
    return () => clearTimeout(timeout);
  }, [session]);

  async function logout() {
    if (!session) {
      return;
    }

    setBusy(true);

    try {
      await revokeSession(session.token);
      signOut(session.token);
    } catch (error) {
      if (activeToken.current !== session.token) {
        return;
      }

      if (error instanceof ApiError && error.status === 401) {
        signOut(session.token);
      } else {
        setMessage("logoutFailed");
      }
    } finally {
      if (activeToken.current === session.token) {
        setBusy(false);
      }
    }
  }

  return { session, signIn, signOut, logout, busy, message };
}
