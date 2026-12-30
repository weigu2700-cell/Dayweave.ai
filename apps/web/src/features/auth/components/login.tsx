"use client";

import { ArrowRight, LoaderCircle, Mail } from "lucide-react";
import { redirect } from "next/navigation";
import { useEffect, useState } from "react";
import { Brand } from "@dayweave/ui/web/brand";
import { routes } from "@/config/routes";
import { useSession } from "../session/session-provider";
import { ApiError } from "@/lib/http/client";
import { login, sendCode, type Session } from "../api/session";

const field = [
  "h-12 rounded-xl border-slate-300 text-[15px] placeholder:text-slate-500",
  "focus:border-blue-500 focus:outline-hidden focus:ring-3 focus:ring-blue-500/10",
].join(" ");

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
  const [pending, setPending] = useState<"code" | "login" | null>(null);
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
    setPending(verify ? "login" : "code");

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
      setPending(null);
    }
  }

  return (
    <main
      className="grid min-h-dvh items-center justify-items-center bg-sky-100 bg-[url(/desk/cover.webp)]
        bg-cover bg-position-[62%_center] px-4 py-8 text-slate-900 md:justify-items-start md:pl-[10vw]"
    >
      <section className="min-w-0 w-full max-w-[27rem] rounded-3xl bg-white p-6 shadow-[0_14px_52px_#12305c24] sm:p-10">
        <Brand />
        <h1 className="mt-8 font-display text-3xl">登录家庭空间</h1>
        <p className="mt-2 text-sm text-slate-500">首次验证成功后自动创建账号。</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit(true);
          }}
        >
          <fieldset disabled={pending !== null} className="mt-7 grid min-w-0 gap-5">
            <label>
              测试邮箱
              <span className="relative mt-2 block">
                <Mail aria-hidden className="pointer-events-none absolute top-4 left-3.5 text-slate-400" size={17} />
                <input
                  className={`${field} mt-0 pl-10`}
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
              </span>
            </label>
            <div className="flex min-w-0 items-end gap-2">
              <label className="min-w-0 flex-1">
                邮箱验证码
                <input
                  className={`${field} px-3 tracking-widest tabular-nums placeholder:tracking-normal`}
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
                className="h-12 bg-blue-50 px-3 text-blue-700 tabular-nums outline-blue-600 enabled:hover:bg-blue-100 sm:px-4"
                type="button"
                disabled={!email.trim() || wait > 0}
                onClick={() => submit(false)}
              >
                {pending === "code" ? "发送中…" : wait ? `${wait}s 后重发` : "获取验证码"}
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
            <button
              className="group flex h-12 items-center justify-center gap-2 bg-[#366bea] text-base text-white shadow-sm outline-blue-600 enabled:hover:bg-[#295dd3] enabled:active:bg-blue-800"
              type="submit"
            >
              {pending === "login" ? (
                <>
                  <LoaderCircle aria-hidden size={17} className="motion-safe:animate-spin" />
                  登录中…
                </>
              ) : (
                <>
                  登录
                  <ArrowRight aria-hidden size={17} className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
                </>
              )}
            </button>
          </fieldset>
          {wait > 0 ? (
            <p role="status" className="mt-5 text-center text-sm text-blue-700">请查收本机收件箱，验证码 5 分钟内有效。</p>
          ) : (
            <p className="mt-5 text-center text-sm text-slate-500">本机联调仅支持 .test 测试邮箱。</p>
          )}
        </form>
      </section>
    </main>
  );
}
