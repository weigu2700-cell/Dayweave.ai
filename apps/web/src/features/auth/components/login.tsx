"use client";

import { redirect } from "next/navigation";
import { useEffect, useState } from "react";
import { routes } from "@/config/routes";
import { useSession } from "../session/session-provider";
import { ApiError } from "@/lib/http/client";
import { login, sendCode, type Session } from "../api/session";

export function Login() {
  const { session, signIn } = useSession();

  if (session) {
    redirect(routes.families);
  }

  return <LoginForm onLogin={signIn} />;
}

function LoginForm({ onLogin }: { onLogin: (session: Session) => void }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!wait) {
      return;
    }

    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function submit(verify: boolean) {
    setError("");
    setBusy(true);

    try {
      if (verify) {
        onLogin(await login(email, code));
      } else {
        await sendCode(email);
        setWait(60);
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setError("验证码无效或已过期，请重新输入。");
      } else if (cause instanceof ApiError && cause.status === 400) {
        setError("请使用以 .test 结尾的有效邮箱。");
      } else {
        setError("操作未完成，请检查本机服务和浏览器存储。");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <section className="grid w-full max-w-4xl overflow-hidden rounded-3xl bg-white shadow-xl shadow-slate-900/10 md:grid-cols-2">
        <div className="landscape" aria-hidden="true" />
        <form
          className="min-w-0 p-6 sm:p-12"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(true);
          }}
        >
          <strong className="brand">DayWeave.ai</strong>
          <h1 className="mt-10">登录家庭空间</h1>
          <p className="mt-2 text-sm text-slate-600">本机联调 · 首次验证成功后自动创建账号</p>
          <fieldset disabled={busy} className="mt-8 grid min-w-0 gap-5">
            <label>
              测试邮箱
              <input
                type="email"
                autoComplete="email"
                placeholder="alex@example.test"
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setCode("");
                  setWait(0);
                  setError("");
                }}
              />
            </label>
            <div className="flex min-w-0 items-end gap-2">
              <label className="min-w-0 flex-1">
                邮箱验证码
                <input
                  placeholder="6 位数字"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={!email.trim() || wait > 0}
                onClick={() => submit(false)}
              >
                {wait ? `${wait}s 后重发` : "获取验证码"}
              </button>
            </div>
            {wait > 0 && <p role="status">请在服务端本机收件箱中查看验证码，5 分钟内有效。</p>}
            {error && <p role="alert">{error}</p>}
            <button className="primary" type="submit">
              {busy ? "请稍候…" : "登录"}
            </button>
          </fieldset>
        </form>
      </section>
    </main>
  );
}
